import { cache } from "react";
import { cookies, headers } from "next/headers";
import { and, asc, eq, inArray } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { withContext } from "@/db/client";
import {
  categories,
  contentEntries,
  contentFields,
  contentTypes,
  entryCategories,
  mediaAssets,
  navigationItems,
  navigationMenus,
  pageSections,
  pages,
  seoMetadata,
  websiteThemes,
  websites,
} from "@/db/schema";
import { mediaPath } from "@/lib/storage";
import { emptySeo, type SeoShape } from "@/lib/seo";
import { isUuid, safeHref } from "@/lib/safe-url";
import { normalizeTheme } from "@/lib/theme";
import type { MediaRef, NavLink, PublicEntry, PublicPage, PublicSection, PublicSite } from "@/lib/public-types";
import { PREVIEW_COOKIE } from "./http";

type SeoRow = typeof seoMetadata.$inferSelect;

function seoFrom(row: SeoRow | undefined, media: Record<string, MediaRef>, fallbackTitle = "", fallbackDescription = ""): SeoShape {
  if (!row) return emptySeo(fallbackTitle, fallbackDescription);
  const data = row.structuredData && typeof row.structuredData === "object" && !Array.isArray(row.structuredData)
    ? row.structuredData as Record<string, unknown>
    : null;
  return {
    title: row.title || fallbackTitle,
    description: row.description || fallbackDescription,
    focusKeyword: row.focusKeyword,
    canonicalUrl: safeHref(row.canonicalUrl),
    ogTitle: row.ogTitle,
    ogDescription: row.ogDescription,
    ogImageUrl: row.ogImageId ? media[row.ogImageId]?.url ?? null : null,
    twitterTitle: row.twitterTitle,
    twitterDescription: row.twitterDescription,
    twitterImageUrl: row.twitterImageId ? media[row.twitterImageId]?.url ?? null : null,
    keywords: row.keywords,
    author: row.author,
    locale: row.locale || "en_IN",
    robotsIndex: row.robotsIndex,
    robotsFollow: row.robotsFollow,
    structuredData: data,
  };
}

async function mediaMap(db: Parameters<Parameters<typeof withContext>[1]>[0], websiteId: string, ids: string[]) {
  const unique = Array.from(new Set(ids.filter(isUuid)));
  if (!unique.length) return {} as Record<string, MediaRef>;
  const rows = await db.select().from(mediaAssets).where(and(
    eq(mediaAssets.websiteId, websiteId),
    inArray(mediaAssets.id, unique),
  ));
  return Object.fromEntries(rows.map((row) => [row.id, {
    id: row.id,
    url: mediaPath(row.storageKey),
    alt: row.alt,
    caption: row.caption,
    width: row.width,
    height: row.height,
  } satisfies MediaRef]));
}

function collectIds(value: unknown, into = new Set<string>()) {
  if (typeof value === "string" && isUuid(value)) into.add(value);
  else if (Array.isArray(value)) value.forEach((item) => collectIds(item, into));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => collectIds(item, into));
  return into;
}

async function resolveWebsiteId(host: string, preview: string | null) {
  const local = host === "localhost" || host === "127.0.0.1";
  return withContext({ publicRead: true }, async (db) => {
    const domain = local ? "localhost" : host;
    const [byDomain] = await db.select().from(websites).where(and(eq(websites.domain, domain), eq(websites.status, "published"))).limit(1);
    if (byDomain) return byDomain.id;
    const fallback = process.env.DEFAULT_WEBSITE_SLUG || "dreamsdesign";
    if (local && fallback) {
      const [bySlug] = await db.select().from(websites).where(and(eq(websites.slug, fallback), eq(websites.status, "published"))).limit(1);
      if (bySlug) return bySlug.id;
    }
    if (local && preview) {
      const [match] = await db.select().from(websites).where(and(eq(websites.slug, preview), eq(websites.status, "published"))).limit(1);
      if (match) return match.id;
    }
    return null;
  });
}

export async function listPublishedWebsites() {
  return withContext({ publicRead: true }, async (db) => {
    return db.select({ name: websites.name, slug: websites.slug }).from(websites).where(eq(websites.status, "published")).orderBy(asc(websites.name));
  });
}

async function loadChrome(websiteId: string): Promise<PublicSite | null> {
  return withContext({ publicRead: true, websiteId }, async (db) => {
    const [website] = await db.select().from(websites).where(eq(websites.id, websiteId)).limit(1);
    if (!website || website.status !== "published") return null;
    const [themeRow] = await db.select().from(websiteThemes).where(and(
      eq(websiteThemes.websiteId, websiteId),
      eq(websiteThemes.status, "published"),
    )).limit(1);
    const [seoRow] = await db.select().from(seoMetadata).where(and(
      eq(seoMetadata.entityType, "website"),
      eq(seoMetadata.entityId, websiteId),
    )).limit(1);
    const menus = await db.select().from(navigationMenus).where(eq(navigationMenus.websiteId, websiteId));
    const items = await db.select().from(navigationItems).where(eq(navigationItems.websiteId, websiteId)).orderBy(asc(navigationItems.sortOrder));
    const sitePages = await db.select().from(pages).where(eq(pages.websiteId, websiteId));
    const siteCategories = await db.select().from(categories).where(eq(categories.websiteId, websiteId));
    const types = await db.select().from(contentTypes).where(eq(contentTypes.websiteId, websiteId));
    const linkedEntryIds = items.map((item) => item.contentEntryId).filter((id): id is string => Boolean(id));
    const linkedEntries = linkedEntryIds.length
      ? await db.select().from(contentEntries).where(and(eq(contentEntries.websiteId, websiteId), inArray(contentEntries.id, linkedEntryIds)))
      : [];
    const ids = collectIds([website.logoMediaId, website.faviconMediaId, seoRow?.ogImageId, seoRow?.twitterImageId]);
    const media = await mediaMap(db, websiteId, Array.from(ids));
    const pageById = new Map(sitePages.map((page) => [page.id, page]));
    const categoryById = new Map(siteCategories.map((category) => [category.id, category]));
    const typeById = new Map(types.map((type) => [type.id, type]));
    const entryById = new Map(linkedEntries.map((entry) => [entry.id, entry]));

    function hrefFor(item: typeof items[number]) {
      if (item.linkType === "page" && item.pageId) {
        const page = pageById.get(item.pageId);
        if (!page) return "/";
        return page.isHomepage ? "/" : `/${page.slug}`;
      }
      if (item.linkType === "category" && item.categoryId) {
        const category = categoryById.get(item.categoryId);
        const type = category?.contentTypeId ? typeById.get(category.contentTypeId) : undefined;
        return category && type ? `/${type.slug}?category=${category.slug}` : "/";
      }
      if (item.linkType === "content" && item.contentEntryId) {
        const entry = entryById.get(item.contentEntryId);
        const type = entry ? typeById.get(entry.contentTypeId) : undefined;
        return entry && type ? `/${type.slug}/${entry.slug}` : "/";
      }
      return safeHref(item.url) || "/";
    }

    function menu(location: string): NavLink[] {
      const menuRow = menus.find((item) => item.location === location) ?? (location === "mobile" ? menus.find((item) => item.location === "header") : undefined);
      if (!menuRow) return [];
      const rows = items.filter((item) => item.menuId === menuRow.id && !item.parentId);
      return rows.map((item) => ({
        id: item.id,
        label: item.label,
        href: hrefFor(item),
        children: items.filter((child) => child.parentId === item.id).map((child) => ({
          id: child.id,
          label: child.label,
          href: hrefFor(child),
        })),
      }));
    }

    const [servicesType] = await db.select().from(contentTypes).where(and(
      eq(contentTypes.websiteId, websiteId),
      eq(contentTypes.slug, "services"),
    )).limit(1);
    const serviceRows = servicesType
      ? await db.select({ title: contentEntries.title, slug: contentEntries.slug }).from(contentEntries).where(and(
        eq(contentEntries.websiteId, websiteId),
        eq(contentEntries.contentTypeId, servicesType.id),
        eq(contentEntries.status, "published"),
      )).orderBy(asc(contentEntries.title))
      : [];
    const [contactSection] = await db.select().from(pageSections).where(and(
      eq(pageSections.websiteId, websiteId),
      eq(pageSections.sectionKey, "contact"),
    )).limit(1);
    const contactConfig = (contactSection?.config ?? {}) as Record<string, unknown>;
    const social = Array.isArray(contactConfig.social)
      ? contactConfig.social.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const record = item as Record<string, unknown>;
        const label = String(record.label ?? "").trim();
        const href = safeHref(record.href);
        return label && href ? [{ label, href }] : [];
      })
      : [];

    return {
      id: website.id,
      name: website.name,
      slug: website.slug,
      domain: website.domain,
      logoUrl: website.logoMediaId ? media[website.logoMediaId]?.url ?? null : null,
      faviconUrl: website.faviconMediaId ? media[website.faviconMediaId]?.url ?? null : null,
      theme: normalizeTheme(themeRow?.tokens),
      seo: seoFrom(seoRow, media, website.name, ""),
      header: menu("header"),
      footer: menu("footer"),
      mobile: menu("mobile"),
      services: serviceRows.map((row) => ({ title: row.title, href: `/services/${row.slug}` })),
      contact: {
        email: typeof contactConfig.email === "string" ? contactConfig.email : "",
        phone: typeof contactConfig.phone === "string" ? contactConfig.phone : "",
      },
      social,
    };
  });
}

async function entriesFor(db: Parameters<Parameters<typeof withContext>[1]>[0], websiteId: string, typeSlugs: string[]) {
  if (!typeSlugs.length) return [] as PublicEntry[];
  const types = await db.select().from(contentTypes).where(and(
    eq(contentTypes.websiteId, websiteId),
    inArray(contentTypes.slug, typeSlugs),
  ));
  if (!types.length) return [];
  const typeById = new Map(types.map((type) => [type.id, type.slug]));
  const rows = await db.select().from(contentEntries).where(and(
    eq(contentEntries.websiteId, websiteId),
    inArray(contentEntries.contentTypeId, types.map((type) => type.id)),
    eq(contentEntries.status, "published"),
  )).limit(120);
  const links = rows.length
    ? await db.select().from(entryCategories).where(and(
      eq(entryCategories.websiteId, websiteId),
      inArray(entryCategories.entryId, rows.map((row) => row.id)),
    ))
    : [];
  const cats = links.length
    ? await db.select().from(categories).where(and(
      eq(categories.websiteId, websiteId),
      inArray(categories.id, links.map((link) => link.categoryId)),
    ))
    : [];
  const catById = new Map(cats.map((category) => [category.id, category]));
  return rows.map((row) => {
    const mine = links.filter((link) => link.entryId === row.id).map((link) => catById.get(link.categoryId)).filter((item): item is NonNullable<typeof item> => Boolean(item));
    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      typeSlug: typeById.get(row.contentTypeId) ?? "",
      values: (row.values ?? {}) as Record<string, unknown>,
      categorySlugs: mine.map((category) => category.slug),
      categoryNames: mine.map((category) => category.name),
    } satisfies PublicEntry;
  });
}

async function queryPage(websiteId: string, slug: string): Promise<PublicPage | null> {
  return withContext({ publicRead: true, websiteId }, async (db) => {
    const page = slug === "__home__"
      ? (await db.select().from(pages).where(and(eq(pages.websiteId, websiteId), eq(pages.isHomepage, true), eq(pages.status, "published"))).limit(1))[0]
      : (await db.select().from(pages).where(and(eq(pages.websiteId, websiteId), eq(pages.slug, slug), eq(pages.status, "published"))).limit(1))[0];
    if (!page) return null;
    const sections = await db.select().from(pageSections).where(eq(pageSections.pageId, page.id)).orderBy(asc(pageSections.sortOrder));
    const visible: PublicSection[] = sections.filter((section) => section.isVisible).map((section) => ({
      id: section.id,
      key: section.sectionKey,
      config: (section.config ?? {}) as Record<string, unknown>,
    }));
    const typeSlugs = Array.from(new Set(visible.map((section) => String(section.config.contentTypeSlug ?? "")).filter(Boolean)));
    const entries = await entriesFor(db, websiteId, typeSlugs);
    const [seoRow] = await db.select().from(seoMetadata).where(and(eq(seoMetadata.entityType, "page"), eq(seoMetadata.entityId, page.id))).limit(1);
    const ids = collectIds([visible, entries, seoRow?.ogImageId, seoRow?.twitterImageId]);
    const media = await mediaMap(db, websiteId, Array.from(ids));
    return {
      id: page.id,
      title: page.title,
      slug: page.slug,
      sections: visible,
      seo: seoFrom(seoRow, media, page.title),
      entries,
      media,
    };
  });
}

export const getPublicSite = cache(async () => {
  const headerStore = await headers();
  const hostHeader = (headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "").split(",")[0].trim().toLowerCase();
  const host = hostHeader.split(":")[0];
  const preview = (await cookies()).get(PREVIEW_COOKIE)?.value ?? null;
  const websiteId = await resolveWebsiteId(host, preview);
  if (!websiteId) return null;
  return unstable_cache(() => loadChrome(websiteId), ["chrome-v4", websiteId], {
    revalidate: 60,
    tags: [`site:${websiteId}`, "sites"],
  })();
});

export function getPublicPage(websiteId: string, slug: string) {
  return unstable_cache(() => queryPage(websiteId, slug), ["page-v5", websiteId, slug], {
    revalidate: 60,
    tags: [`site:${websiteId}`],
  })();
}

export async function getListing(websiteId: string, typeSlug: string) {
  return unstable_cache(() => withContext({ publicRead: true, websiteId }, async (db) => {
    const [type] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, websiteId), eq(contentTypes.slug, typeSlug))).limit(1);
    const display = (type?.displaySettings ?? {}) as { publicListing?: boolean; listLayout?: string; imageField?: string; excerptField?: string };
    if (!type || display.publicListing === false) return null;
    const entries = await entriesFor(db, websiteId, [typeSlug]);
    const cats = await db.select().from(categories).where(eq(categories.websiteId, websiteId)).orderBy(asc(categories.sortOrder));
    const [seoRow] = await db.select().from(seoMetadata).where(and(eq(seoMetadata.entityType, "content_type"), eq(seoMetadata.entityId, type.id))).limit(1);
    const media = await mediaMap(db, websiteId, Array.from(collectIds(entries)));
    return {
      type: {
        name: type.name,
        slug: type.slug,
        description: type.description,
        listLayout: display.listLayout || "grid",
        imageField: display.imageField || "image",
        excerptField: display.excerptField || "summary",
      },
      categories: cats.filter((category) => !category.contentTypeId || category.contentTypeId === type.id).map((category) => ({
        name: category.name,
        slug: category.slug,
      })),
      entries,
      media,
      seo: seoFrom(seoRow, media, type.name, type.description),
    };
  }), ["listing", websiteId, typeSlug], { revalidate: 60, tags: [`site:${websiteId}`] })();
}

export async function getDetail(websiteId: string, typeSlug: string, entrySlug: string) {
  return unstable_cache(() => withContext({ publicRead: true, websiteId }, async (db) => {
    const [type] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, websiteId), eq(contentTypes.slug, typeSlug))).limit(1);
    if (!type) return null;
    const [row] = await db.select().from(contentEntries).where(and(
      eq(contentEntries.websiteId, websiteId),
      eq(contentEntries.contentTypeId, type.id),
      eq(contentEntries.slug, entrySlug),
      eq(contentEntries.status, "published"),
    )).limit(1);
    if (!row) return null;
    const fields = await db.select().from(contentFields).where(eq(contentFields.contentTypeId, type.id)).orderBy(asc(contentFields.displayOrder));
    const entries = await entriesFor(db, websiteId, [typeSlug]);
    const entry = entries.find((item) => item.id === row.id);
    if (!entry) return null;
    const extras = type.slug === "service-areas" ? await entriesFor(db, websiteId, ["services", "testimonials"]) : [];
    const [seoRow] = await db.select().from(seoMetadata).where(and(eq(seoMetadata.entityType, "content_entry"), eq(seoMetadata.entityId, row.id))).limit(1);
    const media = await mediaMap(db, websiteId, Array.from(collectIds([entries, extras, seoRow?.ogImageId])));
    const display = (type.displaySettings ?? {}) as { imageField?: string; excerptField?: string };
    const areas = type.slug === "services"
      ? (await db.select({ title: contentEntries.title, slug: contentEntries.slug, values: contentEntries.values }).from(contentEntries)
        .innerJoin(contentTypes, eq(contentTypes.id, contentEntries.contentTypeId))
        .where(and(
          eq(contentEntries.websiteId, websiteId),
          eq(contentEntries.status, "published"),
          eq(contentTypes.slug, "service-areas"),
        ))).filter((item) => String((item.values as Record<string, unknown> | null)?.serviceSlug ?? "") === entry.slug)
        .map((item) => ({ title: item.title, slug: item.slug }))
      : [];
    return {
      type: { name: type.name, slug: type.slug, imageField: display.imageField || "image", excerptField: display.excerptField || "summary" },
      entry,
      fields: fields.filter((field) => !field.parentFieldId).map((field) => ({
        key: field.key,
        label: field.label,
        fieldType: field.fieldType,
      })),
      related: entries.filter((item) => item.id !== entry.id),
      areas,
      catalog: extras.filter((item) => item.typeSlug === "services"),
      quotes: extras.filter((item) => item.typeSlug === "testimonials").slice(0, 3),
      media,
      seo: seoFrom(seoRow, media, entry.title, String(entry.values[display.excerptField || "summary"] ?? "")),
    };
  }), ["detail-v3", websiteId, typeSlug, entrySlug], { revalidate: 60, tags: [`site:${websiteId}`] })();
}

const SHARED_KEYS = ["features", "process", "testimonials"];

export async function getHomeShared(websiteId: string) {
  return unstable_cache(() => withContext({ publicRead: true, websiteId }, async (db) => {
    const [home] = await db.select().from(pages).where(and(eq(pages.websiteId, websiteId), eq(pages.isHomepage, true))).limit(1);
    if (!home) return { sections: [], entries: [] as PublicEntry[], media: {} as Record<string, MediaRef> };
    const rows = await db.select().from(pageSections).where(and(eq(pageSections.pageId, home.id), eq(pageSections.isVisible, true))).orderBy(asc(pageSections.sortOrder));
    const sections = rows
      .filter((row) => SHARED_KEYS.includes(row.sectionKey))
      .map((row) => ({ key: row.sectionKey, config: (row.config ?? {}) as Record<string, unknown> }));
    const entries = await entriesFor(db, websiteId, ["testimonials", "projects"]);
    const media = await mediaMap(db, websiteId, Array.from(collectIds([sections, entries])));
    return { sections, entries, media };
  }), ["home-shared-v1", websiteId], { revalidate: 60, tags: [`site:${websiteId}`] })();
}

export async function getSitemapEntries(websiteId: string) {
  return withContext({ publicRead: true, websiteId }, async (db) => {
    const sitePages = await db.select().from(pages).where(and(eq(pages.websiteId, websiteId), eq(pages.status, "published")));
    const seoRows = await db.select().from(seoMetadata).where(eq(seoMetadata.websiteId, websiteId));
    const hidden = new Set(seoRows.filter((row) => !row.robotsIndex).map((row) => `${row.entityType}:${row.entityId}`));
    const types = await db.select().from(contentTypes).where(eq(contentTypes.websiteId, websiteId));
    const visibleTypes = types.filter((type) => (type.displaySettings as { publicListing?: boolean } | null)?.publicListing !== false);
    const entries = visibleTypes.length
      ? await db.select().from(contentEntries).where(and(
        eq(contentEntries.websiteId, websiteId),
        eq(contentEntries.status, "published"),
        inArray(contentEntries.contentTypeId, visibleTypes.map((type) => type.id)),
      ))
      : [];
    const typeSlug = new Map(visibleTypes.map((type) => [type.id, type.slug]));
    const urls = [
      ...sitePages.filter((page) => !hidden.has(`page:${page.id}`)).map((page) => page.isHomepage ? "/" : `/${page.slug}`),
      ...visibleTypes.filter((type) => !hidden.has(`content_type:${type.id}`)).map((type) => `/${type.slug}`),
      ...entries.filter((entry) => !hidden.has(`content_entry:${entry.id}`)).map((entry) => `/${typeSlug.get(entry.contentTypeId)}/${entry.slug}`),
    ];
    return Array.from(new Set(urls));
  });
}
