import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import {
  businessTypes,
  categories,
  contentFields,
  contentTypes,
  navigationMenus,
  pageSections,
  pages,
  sectionDefinitions,
  seoMetadata,
  themePresets,
  websiteMembers,
  websiteThemes,
  websites,
  roles,
} from "../db/schema";
import type { BusinessPreset, ContentBlueprint, SectionPreset } from "./business-presets";
import { SECTION_CATALOG } from "./section-catalog";
import { slugify } from "./slug";
import { FALLBACK_THEME, LEDGER_THEME, MODURA_THEME, type ThemeTokens } from "./theme";

const THEMES: Record<string, { name: string; description: string; tokens: ThemeTokens }> = {
  modura: {
    name: "Modura",
    description: "Warm editorial preset inspired by a material-led studio. It is data, not the global design.",
    tokens: MODURA_THEME,
  },
  ledger: {
    name: "Ledger",
    description: "Cool, quiet preset for professional and service businesses.",
    tokens: LEDGER_THEME,
  },
};

export async function syncSystemCatalog(db: Db) {
  for (const [slug, preset] of Object.entries(THEMES)) {
    const [existing] = await db.select().from(themePresets).where(eq(themePresets.slug, slug)).limit(1);
    if (existing) {
      await db.update(themePresets).set({
        name: preset.name,
        description: preset.description,
        tokens: preset.tokens,
        isSystem: true,
      }).where(eq(themePresets.id, existing.id));
    } else {
      await db.insert(themePresets).values({
        slug,
        name: preset.name,
        description: preset.description,
        tokens: preset.tokens,
        isSystem: true,
      });
    }
  }

  for (const section of SECTION_CATALOG) {
    const [existing] = await db.select().from(sectionDefinitions).where(eq(sectionDefinitions.key, section.key)).limit(1);
    const values = {
      name: section.name,
      description: section.description,
      schema: section.schema,
      defaultConfig: section.defaultConfig,
      variants: section.variants,
      isSystem: true,
    };
    if (existing) {
      await db.update(sectionDefinitions).set(values).where(eq(sectionDefinitions.id, existing.id));
    } else {
      await db.insert(sectionDefinitions).values({ key: section.key, ...values });
    }
  }
}

export async function upsertBusinessPreset(db: Db, preset: BusinessPreset, overwrite: boolean) {
  const [theme] = await db.select().from(themePresets).where(eq(themePresets.slug, preset.themeSlug)).limit(1);
  const [existing] = await db.select().from(businessTypes).where(eq(businessTypes.slug, preset.slug)).limit(1);
  const values = {
    name: preset.name,
    description: preset.description,
    defaultSections: preset.homepage,
    defaultContentTypes: preset.contentTypes,
    recommendedCategories: preset.categories,
    defaultThemePresetId: theme?.id ?? null,
    updatedAt: new Date(),
  };
  if (!existing) {
    const [created] = await db.insert(businessTypes).values({ slug: preset.slug, ...values }).returning();
    return created;
  }
  if (overwrite) {
    const [updated] = await db.update(businessTypes).set(values).where(eq(businessTypes.id, existing.id)).returning();
    return updated;
  }
  return existing;
}

export async function provisionWebsite(db: Db, input: {
  name: string;
  slug: string;
  domain?: string | null;
  businessTypeId: string;
  status?: string;
  ownerUserId?: string;
}) {
  const [website] = await db.insert(websites).values({
    name: input.name,
    slug: input.slug,
    domain: input.domain || null,
    businessTypeId: input.businessTypeId,
    status: input.status ?? "draft",
  }).returning();
  await db.execute(sql`select set_config('app.website_id', ${website.id}, true)`);
  await applyMissingDefaults(db, website.id);
  if (input.ownerUserId) await ensureMembership(db, website.id, input.ownerUserId, "owner");
  await db.insert(seoMetadata).values({
    websiteId: website.id,
    entityType: "website",
    entityId: website.id,
    title: input.name,
    description: "",
  });
  return website;
}

export async function ensureMembership(db: Db, websiteId: string, userId: string, roleSlug: string) {
  const [role] = await db.select().from(roles).where(and(eq(roles.slug, roleSlug), isNull(roles.websiteId))).limit(1);
  if (!role) return;
  const [existing] = await db.select().from(websiteMembers).where(and(
    eq(websiteMembers.websiteId, websiteId),
    eq(websiteMembers.userId, userId),
  )).limit(1);
  if (existing) return existing;
  const [created] = await db.insert(websiteMembers).values({
    websiteId,
    userId,
    roleId: role.id,
  }).returning();
  return created;
}

export async function applyMissingDefaults(db: Db, websiteId: string) {
  const [website] = await db.select().from(websites).where(eq(websites.id, websiteId)).limit(1);
  if (!website?.businessTypeId) return;
  const [business] = await db.select().from(businessTypes).where(eq(businessTypes.id, website.businessTypeId)).limit(1);
  if (!business) return;

  const [publishedTheme] = await db.select().from(websiteThemes).where(and(
    eq(websiteThemes.websiteId, websiteId),
    eq(websiteThemes.status, "published"),
  )).limit(1);
  if (!publishedTheme) {
    const preset = business.defaultThemePresetId
      ? (await db.select().from(themePresets).where(eq(themePresets.id, business.defaultThemePresetId)).limit(1))[0]
      : null;
    const tokens = preset?.tokens ?? FALLBACK_THEME;
    await db.insert(websiteThemes).values([
      { websiteId, presetId: preset?.id, name: preset?.name ?? "Custom", status: "published", tokens },
      { websiteId, presetId: preset?.id, name: preset?.name ?? "Custom", status: "draft", tokens },
    ]);
  }

  const blueprints = Array.isArray(business.defaultContentTypes)
    ? business.defaultContentTypes as ContentBlueprint[]
    : [];
  for (const blueprint of blueprints) {
    if (!blueprint?.slug || !blueprint.name) continue;
    const [existingType] = await db.select().from(contentTypes).where(and(
      eq(contentTypes.websiteId, websiteId),
      eq(contentTypes.slug, blueprint.slug),
    )).limit(1);
    if (existingType) continue;
    const [created] = await db.insert(contentTypes).values({
      websiteId,
      name: blueprint.name,
      slug: blueprint.slug,
      description: blueprint.description ?? "",
      icon: blueprint.icon || "folder",
      displaySettings: blueprint.display ?? {},
      supportsSeo: true,
      supportsPublishing: true,
    }).returning();
    let order = 0;
    for (const field of blueprint.fields ?? []) {
      if (!field?.key || !field.fieldType) continue;
      await db.insert(contentFields).values({
        websiteId,
        contentTypeId: created.id,
        label: field.label,
        key: field.key,
        fieldType: field.fieldType,
        required: Boolean(field.required),
        searchable: Boolean(field.searchable),
        placeholder: field.placeholder ?? "",
        displayOrder: order++,
        settings: field.settings ?? null,
      });
    }
  }

  const names = Array.isArray(business.recommendedCategories) ? business.recommendedCategories as string[] : [];
  let categoryOrder = 0;
  for (const name of names) {
    if (typeof name !== "string" || !name.trim()) continue;
    const slug = slugify(name);
    const [existingCategory] = await db.select().from(categories).where(and(
      eq(categories.websiteId, websiteId),
      eq(categories.slug, slug),
    )).limit(1);
    if (existingCategory) continue;
    await db.insert(categories).values({
      websiteId,
      name: name.trim(),
      slug,
      sortOrder: categoryOrder++,
    });
  }

  for (const location of ["header", "footer", "mobile"] as const) {
    const [menu] = await db.select().from(navigationMenus).where(and(
      eq(navigationMenus.websiteId, websiteId),
      eq(navigationMenus.location, location),
    )).limit(1);
    if (!menu) {
      await db.insert(navigationMenus).values({
        websiteId,
        name: location[0].toUpperCase() + location.slice(1),
        location,
      });
    }
  }

  const [homepage] = await db.select().from(pages).where(and(
    eq(pages.websiteId, websiteId),
    eq(pages.isHomepage, true),
  )).limit(1);
  if (!homepage) {
    const [page] = await db.insert(pages).values({
      websiteId,
      title: "Home",
      slug: "home",
      status: "published",
      isHomepage: true,
      publishedAt: new Date(),
    }).returning();
    await db.insert(seoMetadata).values({
      websiteId,
      entityType: "page",
      entityId: page.id,
      title: website.name,
      description: business.description,
    });
    const sections = Array.isArray(business.defaultSections) ? business.defaultSections as SectionPreset[] : [];
    const definitions = await db.select().from(sectionDefinitions);
    const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
    let order = 0;
    for (const section of sections) {
      const definition = byKey.get(section.key);
      if (!definition) continue;
      await db.insert(pageSections).values({
        websiteId,
        pageId: page.id,
        sectionDefinitionId: definition.id,
        sectionKey: section.key,
        sortOrder: order++,
        isVisible: true,
        config: section.config ?? definition.defaultConfig ?? {},
      });
    }
  }
}
