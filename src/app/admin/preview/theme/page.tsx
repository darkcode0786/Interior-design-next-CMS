import { and, asc, eq } from "drizzle-orm";
import { RenderSections } from "@/components/site/sections";
import { SiteFrame } from "@/components/site/frame";
import { emptySeo } from "@/lib/seo";
import { normalizeTheme } from "@/lib/theme";
import { withContext } from "@/db/client";
import { contentEntries, contentTypes, entryCategories, categories, mediaAssets, pageSections, pages, websiteThemes, websites } from "@/db/schema";
import { mediaPath } from "@/lib/storage";
import { isUuid } from "@/lib/safe-url";
import { activeWebsiteId, requireUser } from "@/server/guard";

export const dynamic = "force-dynamic";

export default async function ThemePreview() {
  const user = await requireUser();
  const websiteId = await activeWebsiteId();
  if (!websiteId) return <p className="p-6">Choose a website first.</p>;
  const site = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId }, async (db) => {
    const [website] = await db.select().from(websites).where(eq(websites.id, websiteId)).limit(1);
    const [draft] = await db.select().from(websiteThemes).where(and(eq(websiteThemes.websiteId, websiteId), eq(websiteThemes.status, "draft"))).limit(1);
    const [home] = await db.select().from(pages).where(and(eq(pages.websiteId, websiteId), eq(pages.isHomepage, true))).limit(1);
    const sections = home ? await db.select().from(pageSections).where(eq(pageSections.pageId, home.id)).orderBy(asc(pageSections.sortOrder)) : [];
    const types = await db.select().from(contentTypes).where(eq(contentTypes.websiteId, websiteId));
    const entries = await db.select().from(contentEntries).where(and(eq(contentEntries.websiteId, websiteId), eq(contentEntries.status, "published")));
    const links = entries.length ? await db.select().from(entryCategories).where(eq(entryCategories.websiteId, websiteId)) : [];
    const cats = await db.select().from(categories).where(eq(categories.websiteId, websiteId));
    const media = await db.select().from(mediaAssets).where(eq(mediaAssets.websiteId, websiteId));
    return { website, draft, sections, types, entries, links, cats, media };
  });
  if (!site.website) return <p className="p-6">Website not found.</p>;
  const typeSlug = new Map(site.types.map((type) => [type.id, type.slug]));
  const catById = new Map(site.cats.map((category) => [category.id, category]));
  const media = Object.fromEntries(site.media.map((asset) => [asset.id, { id: asset.id, url: mediaPath(asset.storageKey), alt: asset.alt, caption: asset.caption, width: asset.width, height: asset.height }]));
  const entries = site.entries.map((entry) => {
    const mine = site.links.filter((link) => link.entryId === entry.id).map((link) => catById.get(link.categoryId)).filter((item) => item && isUuid(item.id));
    return {
      id: entry.id,
      title: entry.title,
      slug: entry.slug,
      typeSlug: typeSlug.get(entry.contentTypeId) ?? "",
      values: (entry.values ?? {}) as Record<string, unknown>,
      categorySlugs: mine.map((category) => category!.slug),
      categoryNames: mine.map((category) => category!.name),
    };
  });
  return (
    <SiteFrame site={{
      id: site.website.id,
      name: site.website.name,
      slug: site.website.slug,
      domain: site.website.domain,
      logoUrl: null,
      faviconUrl: null,
      theme: normalizeTheme(site.draft?.tokens),
      seo: emptySeo(site.website.name),
      header: [],
      footer: [],
      mobile: [],
      services: [],
      contact: { email: "", phone: "" },
      social: [],
    }}>
      <p className="site-container pt-4 text-xs uppercase tracking-[0.16em] opacity-60">Draft theme preview</p>
      <RenderSections
        preview
        sections={site.sections.map((section) => ({ id: section.id, key: section.sectionKey, config: (section.config ?? {}) as Record<string, unknown> }))}
        entries={entries}
        media={media}
      />
    </SiteFrame>
  );
}
