"use server";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import {
  activityLogs,
  businessTypes,
  categories,
  contentEntries,
  contentFields,
  contentRelationships,
  contentTypes,
  customers,
  enquiries,
  entryCategories,
  mediaAssets,
  mediaUsages,
  navigationItems,
  navigationMenus,
  pageSections,
  pages,
  sectionDefinitions,
  seoMetadata,
  users,
  websiteMembers,
  websiteThemes,
  websites,
  roles,
} from "@/db/schema";
import { rowsOf, type Db } from "@/db/client";
import { provisionWebsite, syncSystemCatalog } from "@/lib/apply-preset";
import { collectMediaIds, isFieldType, readFormValues, toFormFields, validateValues, type FieldDefinition, type FormField } from "@/lib/fields";
import { extensionFor, imageSize, matchesMagic, safeFilename } from "@/lib/media-bytes";
import { isSlug, slugify } from "@/lib/slug";
import { isUuid, safeHref } from "@/lib/safe-url";
import { deleteObject, putObject } from "@/lib/storage";
import { normalizeTheme } from "@/lib/theme";
import { withPermission, withPlatform } from "../guard";
import { isNextRedirect, PREVIEW_COOKIE, publicError, redirectTo, touchSite, WEBSITE_COOKIE } from "../http";

async function attempt(path: string, work: () => Promise<string | null>) {
  try {
    const websiteId = await work();
    if (websiteId) touchSite(websiteId);
    redirectTo(path, { notice: "Saved." });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    redirectTo(path, { error: publicError(error) });
  }
}

async function log(db: Db, websiteId: string, userId: string, action: string, entityType: string, entityId?: string) {
  await db.insert(activityLogs).values({ websiteId, userId, action, entityType, entityId: entityId ?? null, metadata: {} });
}

function seoFromForm(form: FormData) {
  const raw = String(form.get("seo_structured") ?? "").trim();
  let structuredData: Record<string, unknown> | null = null;
  if (raw) {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Structured data must be a JSON object.");
    structuredData = parsed as Record<string, unknown>;
  }
  const image = String(form.get("seo_og_image") ?? "");
  return {
    title: String(form.get("seo_title") ?? "").slice(0, 180),
    description: String(form.get("seo_description") ?? "").slice(0, 320),
    focusKeyword: String(form.get("seo_focus") ?? "").slice(0, 80),
    canonicalUrl: safeHref(form.get("seo_canonical")),
    ogTitle: String(form.get("seo_og_title") ?? "").slice(0, 180),
    ogDescription: String(form.get("seo_og_description") ?? "").slice(0, 320),
    ogImageId: isUuid(image) ? image : null,
    twitterTitle: String(form.get("seo_twitter_title") ?? "").slice(0, 180),
    twitterDescription: String(form.get("seo_twitter_description") ?? "").slice(0, 320),
    twitterImageId: isUuid(image) ? image : null,
    keywords: String(form.get("seo_keywords") ?? "").slice(0, 300),
    author: String(form.get("seo_author") ?? "").slice(0, 120),
    locale: String(form.get("seo_locale") ?? "en_IN").slice(0, 16) || "en_IN",
    robotsIndex: form.get("seo_index") === "on",
    robotsFollow: form.get("seo_follow") === "on",
    structuredData,
    updatedAt: new Date(),
  };
}

async function saveSeo(db: Db, websiteId: string, entityType: string, entityId: string, form: FormData) {
  const values = seoFromForm(form);
  await db.insert(seoMetadata).values({ websiteId, entityType, entityId, ...values }).onConflictDoUpdate({
    target: [seoMetadata.entityType, seoMetadata.entityId],
    set: values,
  });
}

export async function createWebsite(formData: FormData) {
  await attempt("/admin/websites", async () => withPlatform(async (db, user) => {
    const name = String(formData.get("name") ?? "").trim();
    const slug = slugify(String(formData.get("slug") || name));
    const businessTypeId = String(formData.get("businessTypeId") ?? "");
    if (!name || !isUuid(businessTypeId)) throw new Error("Name and business type are required.");
    const website = await provisionWebsite(db, {
      name,
      slug,
      domain: String(formData.get("domain") ?? "").trim() || null,
      businessTypeId,
      status: formData.get("status") === "published" ? "published" : "draft",
      ownerUserId: user.id,
    });
    (await cookies()).set(WEBSITE_COOKIE, website.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
    await log(db, website.id, user.id, "website.create", "website", website.id);
    return website.id;
  }));
}

export async function saveWebsite(formData: FormData) {
  await attempt("/admin/websites", async () => withPermission("websites.update", async (db, ctx) => {
    const name = String(formData.get("name") ?? "").trim();
    if (!name) throw new Error("Name is required.");
    await db.update(websites).set({
      name,
      slug: slugify(String(formData.get("slug") || name)),
      domain: String(formData.get("domain") ?? "").trim() || null,
      status: ["draft", "published", "archived"].includes(String(formData.get("status"))) ? String(formData.get("status")) : "draft",
      businessTypeId: isUuid(String(formData.get("businessTypeId") ?? "")) ? String(formData.get("businessTypeId")) : null,
      logoMediaId: isUuid(String(formData.get("logoMediaId") ?? "")) ? String(formData.get("logoMediaId")) : null,
      faviconMediaId: isUuid(String(formData.get("faviconMediaId") ?? "")) ? String(formData.get("faviconMediaId")) : null,
      updatedAt: new Date(),
    }).where(eq(websites.id, ctx.websiteId));
    await saveSeo(db, ctx.websiteId, "website", ctx.websiteId, formData);
    await log(db, ctx.websiteId, ctx.user.id, "website.update", "website", ctx.websiteId);
    return ctx.websiteId;
  }));
}

export async function applyDefaults() {
  const { applyMissingDefaults } = await import("@/lib/apply-preset");
  await attempt("/admin/websites", async () => withPermission("websites.update", async (db, ctx) => {
    await applyMissingDefaults(db, ctx.websiteId);
    return ctx.websiteId;
  }));
}

export async function previewSite() {
  const websiteId = await withPermission("site.read", async (db, ctx) => {
    const [site] = await db.select().from(websites).where(eq(websites.id, ctx.websiteId)).limit(1);
    if (!site) throw new Error("Website missing.");
    (await cookies()).set(PREVIEW_COOKIE, site.slug, { httpOnly: false, sameSite: "lax", path: "/", maxAge: 60 * 60 * 8 });
    return ctx.websiteId;
  });
  void websiteId;
  redirectTo("/");
}

export async function saveBusinessType(formData: FormData) {
  await attempt("/admin/business-types", async () => withPlatform(async (db) => {
    const name = String(formData.get("name") ?? "").trim();
    const slug = slugify(String(formData.get("slug") || name));
    const categoriesText = String(formData.get("categories") ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
    let contentTypes: unknown = [];
    let sections: unknown = [];
    const contentRaw = String(formData.get("contentTypes") ?? "").trim();
    const sectionRaw = String(formData.get("sections") ?? "").trim();
    if (contentRaw) contentTypes = JSON.parse(contentRaw);
    if (sectionRaw) sections = JSON.parse(sectionRaw);
    if (!Array.isArray(contentTypes) || !Array.isArray(sections)) throw new Error("Presets must be JSON arrays.");
    const values = {
      name,
      slug,
      description: String(formData.get("description") ?? ""),
      recommendedCategories: categoriesText,
      defaultContentTypes: contentTypes,
      defaultSections: sections,
      defaultThemePresetId: isUuid(String(formData.get("themePresetId") ?? "")) ? String(formData.get("themePresetId")) : null,
      updatedAt: new Date(),
    };
    const id = String(formData.get("id") ?? "");
    if (isUuid(id)) await db.update(businessTypes).set(values).where(eq(businessTypes.id, id));
    else await db.insert(businessTypes).values(values);
    return null;
  }));
}

export async function deleteBusinessType(formData: FormData) {
  await attempt("/admin/business-types", async () => withPlatform(async (db) => {
    const id = String(formData.get("id") ?? "");
    await db.delete(businessTypes).where(eq(businessTypes.id, id));
    return null;
  }));
}

export async function syncSections() {
  await attempt("/admin/sections", async () => withPlatform(async (db) => {
    await syncSystemCatalog(db);
    return null;
  }));
}

export async function createPage(formData: FormData) {
  await attempt("/admin/pages", async () => withPermission("pages.manage", async (db, ctx) => {
    const title = String(formData.get("title") ?? "").trim();
    if (!title) throw new Error("Title is required.");
    const [page] = await db.insert(pages).values({
      websiteId: ctx.websiteId,
      title,
      slug: slugify(String(formData.get("slug") || title)),
      status: "draft",
    }).returning();
    await db.insert(seoMetadata).values({ websiteId: ctx.websiteId, entityType: "page", entityId: page.id, title });
    return ctx.websiteId;
  }));
}

export async function savePage(formData: FormData) {
  const pageId = String(formData.get("pageId") ?? "");
  await attempt(`/admin/pages/${pageId}`, async () => withPermission("pages.manage", async (db, ctx) => {
    const title = String(formData.get("title") ?? "").trim();
    const slug = slugify(String(formData.get("slug") || title));
    if (!isSlug(slug)) throw new Error("Use a simple slug.");
    const status = String(formData.get("status") ?? "draft");
    const homepage = formData.get("isHomepage") === "on";
    if (homepage) await db.update(pages).set({ isHomepage: false, updatedAt: new Date() }).where(eq(pages.websiteId, ctx.websiteId));
    await db.update(pages).set({
      title,
      slug,
      status: ["draft", "published", "archived"].includes(status) ? status : "draft",
      isHomepage: homepage,
      publishedAt: status === "published" ? new Date() : null,
      updatedAt: new Date(),
    }).where(and(eq(pages.id, pageId), eq(pages.websiteId, ctx.websiteId)));
    await saveSeo(db, ctx.websiteId, "page", pageId, formData);
    await log(db, ctx.websiteId, ctx.user.id, "page.save", "page", pageId);
    return ctx.websiteId;
  }));
}

export async function duplicatePage(formData: FormData) {
  const pageId = String(formData.get("pageId") ?? "");
  await attempt("/admin/pages", async () => withPermission("pages.manage", async (db, ctx) => {
    const [page] = await db.select().from(pages).where(and(eq(pages.id, pageId), eq(pages.websiteId, ctx.websiteId))).limit(1);
    if (!page) throw new Error("Page not found.");
    const [copy] = await db.insert(pages).values({
      websiteId: ctx.websiteId,
      title: `${page.title} copy`,
      slug: `${page.slug}-copy`.slice(0, 80),
      status: "draft",
      isHomepage: false,
    }).returning();
    const sections = await db.select().from(pageSections).where(eq(pageSections.pageId, page.id)).orderBy(asc(pageSections.sortOrder));
    if (sections.length) {
      await db.insert(pageSections).values(sections.map((section) => ({
        websiteId: ctx.websiteId,
        pageId: copy.id,
        sectionDefinitionId: section.sectionDefinitionId,
        sectionKey: section.sectionKey,
        sortOrder: section.sortOrder,
        isVisible: section.isVisible,
        config: section.config,
      })));
    }
    await db.insert(seoMetadata).values({ websiteId: ctx.websiteId, entityType: "page", entityId: copy.id, title: copy.title });
    return ctx.websiteId;
  }));
}

export async function deletePage(formData: FormData) {
  const pageId = String(formData.get("pageId") ?? "");
  await attempt("/admin/pages", async () => withPermission("pages.manage", async (db, ctx) => {
    await db.delete(pages).where(and(eq(pages.id, pageId), eq(pages.websiteId, ctx.websiteId)));
    await db.delete(seoMetadata).where(and(eq(seoMetadata.entityType, "page"), eq(seoMetadata.entityId, pageId)));
    return ctx.websiteId;
  }));
}

export async function addSection(formData: FormData) {
  const pageId = String(formData.get("pageId") ?? "");
  await attempt(`/admin/pages/${pageId}`, async () => withPermission("pages.manage", async (db, ctx) => {
    const key = String(formData.get("sectionKey") ?? "");
    const [definition] = await db.select().from(sectionDefinitions).where(eq(sectionDefinitions.key, key)).limit(1);
    if (!definition) throw new Error("Unknown section type.");
    const existing = await db.select().from(pageSections).where(eq(pageSections.pageId, pageId));
    await db.insert(pageSections).values({
      websiteId: ctx.websiteId,
      pageId,
      sectionDefinitionId: definition.id,
      sectionKey: key,
      sortOrder: existing.length,
      config: definition.defaultConfig ?? {},
    });
    return ctx.websiteId;
  }));
}

export async function updateSection(formData: FormData) {
  const pageId = String(formData.get("pageId") ?? "");
  await attempt(`/admin/pages/${pageId}`, async () => withPermission("pages.manage", async (db, ctx) => {
    const sectionId = String(formData.get("sectionId") ?? "");
    const [section] = await db.select().from(pageSections).where(and(eq(pageSections.id, sectionId), eq(pageSections.websiteId, ctx.websiteId))).limit(1);
    const [definition] = section ? await db.select().from(sectionDefinitions).where(eq(sectionDefinitions.key, section.sectionKey)).limit(1) : [];
    if (!section || !definition) throw new Error("Section not found.");
    const fields = ((definition.schema as { fields?: FormField[] })?.fields ?? []);
    const config = readFormValues(formData, fields, "f");
    await db.update(pageSections).set({
      config,
      isVisible: formData.get("isVisible") === "on",
      updatedAt: new Date(),
    }).where(eq(pageSections.id, section.id));
    const refs = collectMediaIds(fields, config);
    await db.delete(mediaUsages).where(and(eq(mediaUsages.entityType, "page_section"), eq(mediaUsages.entityId, section.id)));
    const ids = Array.from(new Set(refs.map((ref) => ref.id)));
    if (ids.length) {
      const owned = await db.select({ id: mediaAssets.id }).from(mediaAssets).where(and(eq(mediaAssets.websiteId, ctx.websiteId), inArray(mediaAssets.id, ids)));
      const allowed = new Set(owned.map((row) => row.id));
      const usable = refs.filter((ref) => allowed.has(ref.id));
      if (usable.length) {
        await db.insert(mediaUsages).values(usable.map((ref) => ({
          websiteId: ctx.websiteId,
          mediaId: ref.id,
          entityType: "page_section",
          entityId: section.id,
          fieldKey: ref.fieldKey,
        })));
      }
    }
    return ctx.websiteId;
  }));
}

export async function deleteSection(formData: FormData) {
  const pageId = String(formData.get("pageId") ?? "");
  await attempt(`/admin/pages/${pageId}`, async () => withPermission("pages.manage", async (db, ctx) => {
    const sectionId = String(formData.get("sectionId") ?? "");
    await db.delete(pageSections).where(and(eq(pageSections.id, sectionId), eq(pageSections.websiteId, ctx.websiteId)));
    return ctx.websiteId;
  }));
}

export async function reorderSections(pageId: string, ids: string[]) {
  const websiteId = await withPermission("pages.manage", async (db, ctx) => {
    for (let index = 0; index < ids.length; index += 1) {
      await db.update(pageSections).set({ sortOrder: index, updatedAt: new Date() }).where(and(
        eq(pageSections.id, ids[index]),
        eq(pageSections.pageId, pageId),
        eq(pageSections.websiteId, ctx.websiteId),
      ));
    }
    return ctx.websiteId;
  });
  touchSite(websiteId);
}

export async function saveContentType(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await attempt(isUuid(id) ? `/admin/content-types/${id}` : "/admin/content-types", async () => withPermission("content.manage", async (db, ctx) => {
    const name = String(formData.get("name") ?? "").trim();
    const slug = slugify(String(formData.get("slug") || name));
    const values = {
      name,
      slug,
      description: String(formData.get("description") ?? ""),
      icon: String(formData.get("icon") || "folder"),
      supportsSeo: formData.get("supportsSeo") === "on",
      supportsPublishing: formData.get("supportsPublishing") === "on",
      displaySettings: {
        publicListing: formData.get("publicListing") === "on",
        listLayout: String(formData.get("listLayout") || "grid"),
        detailLayout: "article",
        imageField: String(formData.get("imageField") || "image"),
        excerptField: String(formData.get("excerptField") || "summary"),
      },
      updatedAt: new Date(),
    };
    if (isUuid(id)) {
      await db.update(contentTypes).set(values).where(and(eq(contentTypes.id, id), eq(contentTypes.websiteId, ctx.websiteId)));
      await saveSeo(db, ctx.websiteId, "content_type", id, formData);
    } else {
      const [created] = await db.insert(contentTypes).values({ websiteId: ctx.websiteId, ...values }).returning();
      await db.insert(seoMetadata).values({ websiteId: ctx.websiteId, entityType: "content_type", entityId: created.id, title: name });
    }
    return ctx.websiteId;
  }));
}

export async function deleteContentType(formData: FormData) {
  await attempt("/admin/content-types", async () => withPermission("content.manage", async (db, ctx) => {
    await db.delete(contentTypes).where(and(eq(contentTypes.id, String(formData.get("id"))), eq(contentTypes.websiteId, ctx.websiteId)));
    return ctx.websiteId;
  }));
}

export async function saveField(formData: FormData) {
  const typeId = String(formData.get("contentTypeId") ?? "");
  await attempt(`/admin/content-types/${typeId}`, async () => withPermission("content.manage", async (db, ctx) => {
    const fieldType = String(formData.get("fieldType") ?? "");
    if (!isFieldType(fieldType)) throw new Error("Choose a supported field type.");
    const label = String(formData.get("label") ?? "").trim();
    const key = slugify(String(formData.get("key") || label)).replace(/-/g, "_");
    if (!/^[a-z][a-z0-9_]{0,40}$/.test(key)) throw new Error("Field key must start with a letter.");
    const options = String(formData.get("options") ?? "").split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
      const [left, right] = line.split("|");
      return { label: (left || right).trim(), value: slugify((right || left).trim()).replace(/-/g, "_") };
    });
    const parentFieldId = isUuid(String(formData.get("parentFieldId") ?? "")) ? String(formData.get("parentFieldId")) : null;
    const values = {
      label,
      key,
      fieldType,
      description: String(formData.get("description") ?? ""),
      placeholder: String(formData.get("placeholder") ?? ""),
      required: formData.get("required") === "on",
      searchable: formData.get("searchable") === "on",
      settings: { options, multiple: formData.get("multiple") === "on", contentTypeSlug: String(formData.get("contentTypeSlug") ?? ""), maxItems: Number(formData.get("maxItems") || 12) },
      visibility: String(formData.get("visibilityField") ?? "").trim()
        ? { field: String(formData.get("visibilityField")), equals: String(formData.get("visibilityEquals") ?? "") }
        : null,
      parentFieldId,
      updatedAt: new Date(),
    };
    const id = String(formData.get("id") ?? "");
    if (isUuid(id)) await db.update(contentFields).set(values).where(and(eq(contentFields.id, id), eq(contentFields.websiteId, ctx.websiteId)));
    else await db.insert(contentFields).values({ websiteId: ctx.websiteId, contentTypeId: typeId, displayOrder: Number(formData.get("displayOrder") || 50), ...values });
    return ctx.websiteId;
  }));
}

export async function deleteField(formData: FormData) {
  const typeId = String(formData.get("contentTypeId") ?? "");
  await attempt(`/admin/content-types/${typeId}`, async () => withPermission("content.manage", async (db, ctx) => {
    await db.delete(contentFields).where(and(eq(contentFields.id, String(formData.get("id"))), eq(contentFields.websiteId, ctx.websiteId)));
    return ctx.websiteId;
  }));
}

export async function moveField(formData: FormData) {
  const typeId = String(formData.get("contentTypeId") ?? "");
  await attempt(`/admin/content-types/${typeId}`, async () => withPermission("content.manage", async (db, ctx) => {
    const rows = await db.select().from(contentFields).where(and(eq(contentFields.contentTypeId, typeId), eq(contentFields.websiteId, ctx.websiteId))).orderBy(asc(contentFields.displayOrder));
    const index = rows.findIndex((row) => row.id === String(formData.get("id")));
    const next = index + (formData.get("direction") === "up" ? -1 : 1);
    if (index < 0 || next < 0 || next >= rows.length) return ctx.websiteId;
    const current = rows[index];
    const swap = rows[next];
    await db.update(contentFields).set({ displayOrder: swap.displayOrder }).where(eq(contentFields.id, current.id));
    await db.update(contentFields).set({ displayOrder: current.displayOrder }).where(eq(contentFields.id, swap.id));
    return ctx.websiteId;
  }));
}

export async function saveEntry(formData: FormData) {
  const typeSlug = String(formData.get("typeSlug") ?? "");
  const entryId = String(formData.get("entryId") ?? "");
  await attempt(`/admin/content/${typeSlug}`, async () => withPermission("content.manage", async (db, ctx) => {
    const [type] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, ctx.websiteId), eq(contentTypes.slug, typeSlug))).limit(1);
    if (!type) throw new Error("Content type not found.");
    const fieldRows = await db.select().from(contentFields).where(eq(contentFields.contentTypeId, type.id)).orderBy(asc(contentFields.displayOrder));
    const definitions: FieldDefinition[] = fieldRows.map((field) => ({
      id: field.id,
      key: field.key,
      label: field.label,
      fieldType: field.fieldType,
      required: field.required,
      description: field.description,
      placeholder: field.placeholder,
      validation: field.validation as FieldDefinition["validation"],
      visibility: field.visibility as FieldDefinition["visibility"],
      settings: field.settings as FieldDefinition["settings"],
      parentFieldId: field.parentFieldId,
      displayOrder: field.displayOrder,
      searchable: field.searchable,
    }));
    const raw = readFormValues(formData, toFormFields(definitions), "values");
    const validated = validateValues(definitions, raw);
    if (validated.errors.length) throw new Error(validated.errors[0]);
    const title = String(formData.get("title") ?? "").trim();
    const slug = slugify(String(formData.get("slug") || title));
    const status = type.supportsPublishing ? String(formData.get("status") || "draft") : "published";
    const values = {
      title,
      slug,
      status: ["draft", "published", "archived"].includes(status) ? status : "draft",
      values: validated.values,
      searchText: `${title} ${validated.searchText}`.slice(0, 4000),
      publishedAt: status === "published" ? new Date() : null,
      updatedAt: new Date(),
    };
    const saved = isUuid(entryId)
      ? (await db.update(contentEntries).set(values).where(and(eq(contentEntries.id, entryId), eq(contentEntries.websiteId, ctx.websiteId))).returning())[0]
      : (await db.insert(contentEntries).values({ websiteId: ctx.websiteId, contentTypeId: type.id, ...values }).returning())[0];
    if (!saved) throw new Error("Entry could not be saved.");
    await db.delete(entryCategories).where(eq(entryCategories.entryId, saved.id));
    const categoryIds = formData.getAll("categoryId").map(String).filter(isUuid);
    if (categoryIds.length) {
      await db.insert(entryCategories).values(categoryIds.map((categoryId) => ({ entryId: saved.id, categoryId, websiteId: ctx.websiteId })));
    }
    await db.delete(contentRelationships).where(eq(contentRelationships.fromEntryId, saved.id));
    for (const field of definitions.filter((field) => field.fieldType === "relationship")) {
      const related = validated.values[field.key];
      const ids = (Array.isArray(related) ? related : [related]).map(String).filter(isUuid);
      for (let index = 0; index < ids.length; index += 1) {
        await db.insert(contentRelationships).values({
          websiteId: ctx.websiteId,
          fieldId: field.id!,
          fromEntryId: saved.id,
          toEntryId: ids[index],
          sortOrder: index,
        });
      }
    }
    if (type.supportsSeo) await saveSeo(db, ctx.websiteId, "content_entry", saved.id, formData);
    const refs = collectMediaIds(toFormFields(definitions), validated.values);
    await db.delete(mediaUsages).where(and(eq(mediaUsages.entityType, "content_entry"), eq(mediaUsages.entityId, saved.id)));
    if (refs.length) {
      await db.insert(mediaUsages).values(refs.map((ref) => ({
        websiteId: ctx.websiteId,
        mediaId: ref.id,
        entityType: "content_entry",
        entityId: saved.id,
        fieldKey: ref.fieldKey,
      })));
    }
    await log(db, ctx.websiteId, ctx.user.id, "entry.save", "content_entry", saved.id);
    return ctx.websiteId;
  }));
}

export async function uploadProject(formData: FormData) {
  await attempt("/admin/content/projects", async () => withPermission("content.manage", async (db, ctx) => {
    const title = String(formData.get("title") ?? "").trim();
    const file = formData.get("file");
    if (!title) throw new Error("Add a project title.");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a project image.");
    const [type] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, ctx.websiteId), eq(contentTypes.slug, "projects"))).limit(1);
    if (!type) throw new Error("Projects are not set up.");
    const mediaId = await insertUploaded(db, ctx, file, title);
    const slug = slugify(title);
    const [saved] = await db.insert(contentEntries).values({
      websiteId: ctx.websiteId,
      contentTypeId: type.id,
      title,
      slug,
      status: "published",
      values: { cover: mediaId, summary: "" },
      searchText: title,
      publishedAt: new Date(),
    }).returning();
    await db.insert(mediaUsages).values({ websiteId: ctx.websiteId, mediaId, entityType: "content_entry", entityId: saved.id, fieldKey: "cover" });
    return ctx.websiteId;
  }));
}

export async function uploadStyle(formData: FormData) {
  await attempt("/admin/styles", async () => withPermission("content.manage", async (db, ctx) => {
    const file = formData.get("file");
    const title = String(formData.get("title") ?? "").trim() || "Style";
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a style image.");
    const section = await styleSection(db, ctx.websiteId);
    const mediaId = await insertUploaded(db, ctx, file, title);
    const images = Array.isArray(section.config.images) ? section.config.images.map(String) : [];
    await db.update(pageSections).set({ config: { ...section.config, images: [...images, mediaId] }, updatedAt: new Date() }).where(eq(pageSections.id, section.id));
    await db.insert(mediaUsages).values({ websiteId: ctx.websiteId, mediaId, entityType: "page_section", entityId: section.id, fieldKey: "images" });
    return ctx.websiteId;
  }));
}

export async function deleteStyle(formData: FormData) {
  await attempt("/admin/styles", async () => withPermission("content.manage", async (db, ctx) => {
    const mediaId = String(formData.get("mediaId") ?? "");
    const section = await styleSection(db, ctx.websiteId);
    const images = (Array.isArray(section.config.images) ? section.config.images.map(String) : []).filter((id) => id !== mediaId);
    await db.update(pageSections).set({ config: { ...section.config, images }, updatedAt: new Date() }).where(eq(pageSections.id, section.id));
    await db.delete(mediaUsages).where(and(eq(mediaUsages.mediaId, mediaId), eq(mediaUsages.entityId, section.id)));
    const left = await db.select().from(mediaUsages).where(eq(mediaUsages.mediaId, mediaId));
    if (!left.length) {
      const [asset] = await db.delete(mediaAssets).where(and(eq(mediaAssets.id, mediaId), eq(mediaAssets.websiteId, ctx.websiteId))).returning();
      if (asset) await deleteObject(asset.storageKey);
    }
    return ctx.websiteId;
  }));
}

async function styleSection(db: Db, websiteId: string) {
  const [page] = await db.select().from(pages).where(and(eq(pages.websiteId, websiteId), eq(pages.slug, "styles"))).limit(1);
  if (!page) throw new Error("The styles page is missing.");
  const [section] = await db.select().from(pageSections).where(and(eq(pageSections.pageId, page.id), eq(pageSections.sectionKey, "gallery"))).limit(1);
  if (!section) throw new Error("The styles gallery is missing.");
  return { id: section.id, config: (section.config ?? {}) as Record<string, unknown> };
}

async function insertUploaded(db: Db, ctx: { websiteId: string; user: { id: string } }, file: File, alt: string) {
  const stored = await storeFile(file);
  const id = crypto.randomUUID();
  const key = `${ctx.websiteId}/${id}.${stored.extension}`;
  await putObject(key, stored.bytes);
  await db.insert(mediaAssets).values({
    id,
    websiteId: ctx.websiteId,
    storageKey: key,
    filename: stored.filename,
    mimeType: stored.mime,
    sizeBytes: stored.size,
    alt: alt.slice(0, 180),
    width: stored.dimensions?.width,
    height: stored.dimensions?.height,
  });
  return id;
}

export async function deleteEntry(formData: FormData) {
  await attempt(`/admin/content/${formData.get("typeSlug")}`, async () => withPermission("content.manage", async (db, ctx) => {
    const entryId = String(formData.get("entryId"));
    const [entry] = await db.select().from(contentEntries).where(and(eq(contentEntries.id, entryId), eq(contentEntries.websiteId, ctx.websiteId))).limit(1);
    const cover = entry ? String((entry.values as Record<string, unknown>).cover ?? (entry.values as Record<string, unknown>).image ?? "") : "";
    await db.delete(mediaUsages).where(and(eq(mediaUsages.entityType, "content_entry"), eq(mediaUsages.entityId, entryId)));
    await db.delete(contentEntries).where(and(eq(contentEntries.id, entryId), eq(contentEntries.websiteId, ctx.websiteId)));
    if (isUuid(cover)) {
      const left = await db.select().from(mediaUsages).where(eq(mediaUsages.mediaId, cover));
      if (!left.length) {
        const [asset] = await db.delete(mediaAssets).where(and(eq(mediaAssets.id, cover), eq(mediaAssets.websiteId, ctx.websiteId))).returning();
        if (asset) await deleteObject(asset.storageKey);
      }
    }
    return ctx.websiteId;
  }));
}

export async function saveCategory(formData: FormData) {
  await attempt("/admin/categories", async () => withPermission("content.manage", async (db, ctx) => {
    const name = String(formData.get("name") ?? "").trim();
    const values = {
      name,
      slug: slugify(String(formData.get("slug") || name)),
      description: String(formData.get("description") ?? ""),
      contentTypeId: isUuid(String(formData.get("contentTypeId") ?? "")) ? String(formData.get("contentTypeId")) : null,
      parentId: isUuid(String(formData.get("parentId") ?? "")) ? String(formData.get("parentId")) : null,
      updatedAt: new Date(),
    };
    const id = String(formData.get("id") ?? "");
    if (isUuid(id)) await db.update(categories).set(values).where(and(eq(categories.id, id), eq(categories.websiteId, ctx.websiteId)));
    else await db.insert(categories).values({ websiteId: ctx.websiteId, ...values });
    return ctx.websiteId;
  }));
}

export async function deleteCategory(formData: FormData) {
  await attempt("/admin/categories", async () => withPermission("content.manage", async (db, ctx) => {
    await db.delete(categories).where(and(eq(categories.id, String(formData.get("id"))), eq(categories.websiteId, ctx.websiteId)));
    return ctx.websiteId;
  }));
}

export async function saveMenuItem(formData: FormData) {
  await attempt("/admin/navigation", async () => withPermission("navigation.manage", async (db, ctx) => {
    const menuId = String(formData.get("menuId") ?? "");
    const values = {
      label: String(formData.get("label") ?? "").trim(),
      linkType: String(formData.get("linkType") || "url"),
      pageId: isUuid(String(formData.get("pageId") ?? "")) ? String(formData.get("pageId")) : null,
      categoryId: isUuid(String(formData.get("categoryId") ?? "")) ? String(formData.get("categoryId")) : null,
      contentEntryId: isUuid(String(formData.get("contentEntryId") ?? "")) ? String(formData.get("contentEntryId")) : null,
      url: safeHref(formData.get("url")) || null,
      parentId: isUuid(String(formData.get("parentId") ?? "")) ? String(formData.get("parentId")) : null,
      isVisible: formData.get("isVisible") === "on",
      openInNewTab: formData.get("openInNewTab") === "on",
    };
    const id = String(formData.get("id") ?? "");
    if (isUuid(id)) await db.update(navigationItems).set(values).where(and(eq(navigationItems.id, id), eq(navigationItems.websiteId, ctx.websiteId)));
    else {
      const siblings = await db.select().from(navigationItems).where(eq(navigationItems.menuId, menuId));
      await db.insert(navigationItems).values({ websiteId: ctx.websiteId, menuId, sortOrder: siblings.length, ...values });
    }
    return ctx.websiteId;
  }));
}

export async function deleteMenuItem(formData: FormData) {
  await attempt("/admin/navigation", async () => withPermission("navigation.manage", async (db, ctx) => {
    await db.delete(navigationItems).where(and(eq(navigationItems.id, String(formData.get("id"))), eq(navigationItems.websiteId, ctx.websiteId)));
    return ctx.websiteId;
  }));
}

export async function moveMenuItem(formData: FormData) {
  await attempt("/admin/navigation", async () => withPermission("navigation.manage", async (db, ctx) => {
    const menuId = String(formData.get("menuId") ?? "");
    const rows = await db.select().from(navigationItems).where(and(eq(navigationItems.menuId, menuId), eq(navigationItems.websiteId, ctx.websiteId))).orderBy(asc(navigationItems.sortOrder));
    const index = rows.findIndex((row) => row.id === String(formData.get("id")));
    const next = index + (formData.get("direction") === "up" ? -1 : 1);
    if (index < 0 || next < 0 || next >= rows.length) return ctx.websiteId;
    await db.update(navigationItems).set({ sortOrder: rows[next].sortOrder }).where(eq(navigationItems.id, rows[index].id));
    await db.update(navigationItems).set({ sortOrder: rows[index].sortOrder }).where(eq(navigationItems.id, rows[next].id));
    return ctx.websiteId;
  }));
}

export async function saveTheme(formData: FormData) {
  await attempt("/admin/theme", async () => withPermission("theme.manage", async (db, ctx) => {
    const tokens = normalizeTheme({
      colors: {
        primary: formData.get("primary"),
        secondary: formData.get("secondary"),
        background: formData.get("background"),
        text: formData.get("text"),
        accent: formData.get("accent"),
      },
      fonts: { heading: formData.get("headingFont"), body: formData.get("bodyFont") },
      radius: formData.get("radius"),
      buttonStyle: formData.get("buttonStyle"),
      containerWidth: formData.get("containerWidth"),
      sectionSpacing: formData.get("sectionSpacing"),
      typeScale: formData.get("typeScale"),
    });
    const [draft] = await db.select().from(websiteThemes).where(and(eq(websiteThemes.websiteId, ctx.websiteId), eq(websiteThemes.status, "draft"))).limit(1);
    if (draft) await db.update(websiteThemes).set({ tokens, updatedAt: new Date() }).where(eq(websiteThemes.id, draft.id));
    else await db.insert(websiteThemes).values({ websiteId: ctx.websiteId, status: "draft", tokens, name: "Draft" });
    return ctx.websiteId;
  }));
}

export async function publishTheme() {
  await attempt("/admin/theme", async () => withPermission("theme.manage", async (db, ctx) => {
    const [draft] = await db.select().from(websiteThemes).where(and(eq(websiteThemes.websiteId, ctx.websiteId), eq(websiteThemes.status, "draft"))).limit(1);
    if (!draft) throw new Error("Save a draft first.");
    const [published] = await db.select().from(websiteThemes).where(and(eq(websiteThemes.websiteId, ctx.websiteId), eq(websiteThemes.status, "published"))).limit(1);
    if (published) await db.update(websiteThemes).set({ tokens: draft.tokens, presetId: draft.presetId, updatedAt: new Date() }).where(eq(websiteThemes.id, published.id));
    else await db.insert(websiteThemes).values({ websiteId: ctx.websiteId, status: "published", tokens: draft.tokens, name: "Published" });
    await log(db, ctx.websiteId, ctx.user.id, "theme.publish", "website_theme", ctx.websiteId);
    return ctx.websiteId;
  }));
}

async function storeFile(file: File) {
  if (file.size > 8 * 1024 * 1024) throw new Error("Files must be 8MB or smaller.");
  const mime = file.type;
  const extension = extensionFor(mime);
  if (!extension) throw new Error("Use a JPEG, PNG, WebP, GIF, or PDF.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!matchesMagic(bytes, mime)) throw new Error("The file contents do not match its type.");
  return { bytes, mime, extension, filename: safeFilename(file.name), size: bytes.length, dimensions: imageSize(bytes, mime) };
}

export async function uploadMedia(formData: FormData) {
  await attempt("/admin/media", async () => withPermission("media.manage", async (db, ctx) => {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a file.");
    const stored = await storeFile(file);
    const id = crypto.randomUUID();
    const key = `${ctx.websiteId}/${id}.${stored.extension}`;
    await putObject(key, stored.bytes);
    await db.insert(mediaAssets).values({
      id,
      websiteId: ctx.websiteId,
      storageKey: key,
      filename: stored.filename,
      mimeType: stored.mime,
      sizeBytes: stored.size,
      alt: String(formData.get("alt") ?? "").slice(0, 180),
      caption: String(formData.get("caption") ?? "").slice(0, 240),
      width: stored.dimensions?.width,
      height: stored.dimensions?.height,
    });
    await log(db, ctx.websiteId, ctx.user.id, "media.upload", "media_asset", id);
    return ctx.websiteId;
  }));
}

export async function updateMedia(formData: FormData) {
  await attempt("/admin/media", async () => withPermission("media.manage", async (db, ctx) => {
    const id = String(formData.get("id") ?? "");
    const file = formData.get("file");
    const patch: { alt: string; caption: string; updatedAt: Date; filename?: string; mimeType?: string; sizeBytes?: number; width?: number | null; height?: number | null } = {
      alt: String(formData.get("alt") ?? "").slice(0, 180),
      caption: String(formData.get("caption") ?? "").slice(0, 240),
      updatedAt: new Date(),
    };
    if (file instanceof File && file.size > 0) {
      const [current] = await db.select().from(mediaAssets).where(and(eq(mediaAssets.id, id), eq(mediaAssets.websiteId, ctx.websiteId))).limit(1);
      if (!current) throw new Error("Media not found.");
      const stored = await storeFile(file);
      await putObject(current.storageKey, stored.bytes);
      patch.filename = stored.filename;
      patch.mimeType = stored.mime;
      patch.sizeBytes = stored.size;
      patch.width = stored.dimensions?.width ?? null;
      patch.height = stored.dimensions?.height ?? null;
    }
    await db.update(mediaAssets).set(patch).where(and(eq(mediaAssets.id, id), eq(mediaAssets.websiteId, ctx.websiteId)));
    return ctx.websiteId;
  }));
}

export async function deleteMedia(formData: FormData) {
  await attempt("/admin/media", async () => withPermission("media.manage", async (db, ctx) => {
    const id = String(formData.get("id") ?? "");
    const usages = await db.select().from(mediaUsages).where(eq(mediaUsages.mediaId, id));
    if (usages.length) throw new Error("This file is still used. Remove it from the page or entry first.");
    const [asset] = await db.delete(mediaAssets).where(and(eq(mediaAssets.id, id), eq(mediaAssets.websiteId, ctx.websiteId))).returning();
    if (asset) await deleteObject(asset.storageKey);
    return ctx.websiteId;
  }));
}

export async function updateEnquiry(formData: FormData) {
  await attempt("/admin/enquiries", async () => withPermission("enquiries.manage", async (db, ctx) => {
    await db.update(enquiries).set({ status: String(formData.get("status") || "read") }).where(and(
      eq(enquiries.id, String(formData.get("id"))),
      eq(enquiries.websiteId, ctx.websiteId),
    ));
    return ctx.websiteId;
  }));
}

export async function saveCustomer(formData: FormData) {
  await attempt("/admin/customers", async () => withPermission("customers.manage", async (db, ctx) => {
    const values = {
      name: String(formData.get("name") ?? "").trim(),
      email: String(formData.get("email") ?? "").trim(),
      phone: String(formData.get("phone") ?? "").trim(),
      notes: String(formData.get("notes") ?? ""),
      updatedAt: new Date(),
    };
    const id = String(formData.get("id") ?? "");
    if (isUuid(id)) await db.update(customers).set(values).where(and(eq(customers.id, id), eq(customers.websiteId, ctx.websiteId)));
    else await db.insert(customers).values({ websiteId: ctx.websiteId, ...values });
    return ctx.websiteId;
  }));
}

export async function createUser(formData: FormData) {
  await attempt("/admin/members", async () => withPlatform(async (db, actor) => {
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const name = String(formData.get("name") ?? "").trim() || email;
    const password = String(formData.get("password") ?? "");
    if (!email.includes("@") || password.length < 8) throw new Error("Use an email and a password of at least 8 characters.");
    const bcrypt = await import("bcryptjs");
    const hash = await bcrypt.hash(password, 10);
    const rows = await rowsOf<{ create_cms_user: string }>(db, sql`select create_cms_user(${email}, ${name}, ${hash}, true)`);
    const userId = rows[0]?.create_cms_user;
    if (!userId) throw new Error("User was not created.");
    const websiteId = String(formData.get("websiteId") ?? "");
    if (isUuid(websiteId)) {
      const [role] = await db.select().from(roles).where(eq(roles.slug, "owner")).limit(1);
      if (role) await db.insert(websiteMembers).values({ websiteId, userId, roleId: role.id });
    }
    void actor;
    return isUuid(websiteId) ? websiteId : null;
  }));
}

export async function addMember(formData: FormData) {
  await attempt("/admin/members", async () => withPermission("members.manage", async (db, ctx) => {
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const found = await rowsOf<{ id: string }>(db, sql`select id from login_lookup(${email})`);
    if (!found[0]) throw new Error("No account uses that email yet.");
    const [role] = await db.select().from(roles).where(eq(roles.slug, "owner")).limit(1);
    if (!role) throw new Error("Role not found.");
    await db.insert(websiteMembers).values({ websiteId: ctx.websiteId, userId: found[0].id, roleId: role.id });
    return ctx.websiteId;
  }));
}

export async function removeMember(formData: FormData) {
  await attempt("/admin/members", async () => withPermission("members.manage", async (db, ctx) => {
    await db.delete(websiteMembers).where(and(eq(websiteMembers.id, String(formData.get("id"))), eq(websiteMembers.websiteId, ctx.websiteId)));
    return ctx.websiteId;
  }));
}
