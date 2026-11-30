import { and, asc, desc, eq, sql } from "drizzle-orm";
import { withContext } from "@/db/client";
import {
  activityLogs,
  businessTypes,
  categories,
  contentEntries,
  contentFields,
  contentTypes,
  customers,
  enquiries,
  mediaAssets,
  mediaUsages,
  navigationItems,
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
  users,
} from "@/db/schema";
import { activeWebsiteId, requireUser } from "./guard";

export async function adminContext() {
  const user = await requireUser();
  const slug = process.env.DEFAULT_WEBSITE_SLUG || "dreamsdesign";
  const siteList = await withContext({ userId: user.id, platform: user.isPlatformAdmin }, async (db) => {
    return db.select().from(websites).orderBy(asc(websites.name));
  });
  const active = siteList.find((site) => site.slug === slug) ?? siteList[0] ?? null;
  const types = active
    ? await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: active.id }, async (db) => {
      return db.select().from(contentTypes).where(eq(contentTypes.websiteId, active.id)).orderBy(asc(contentTypes.name));
    })
    : [];
  return { user, websiteId: active?.id ?? null, websites: active ? [active] : [], website: active, contentTypes: types };
}

export async function websiteScope<T>(fn: (db: Parameters<Parameters<typeof withContext>[1]>[0], websiteId: string, userId: string, platform: boolean) => Promise<T>) {
  const { user, website } = await adminContext();
  if (!website) return null;
  return withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, (db) => fn(db, website.id, user.id, user.isPlatformAdmin));
}

export { and, asc, desc, eq, sql, activityLogs, businessTypes, categories, contentEntries, contentFields, contentTypes, customers, enquiries, mediaAssets, mediaUsages, navigationItems, navigationMenus, pageSections, pages, sectionDefinitions, seoMetadata, themePresets, websiteMembers, websiteThemes, websites, roles, users };
