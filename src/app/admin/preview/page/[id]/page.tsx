import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { RenderSections } from "@/components/site/sections";
import { SiteFrame } from "@/components/site/frame";
import { emptySeo } from "@/lib/seo";
import { normalizeTheme } from "@/lib/theme";
import { mediaPath } from "@/lib/storage";
import { withContext } from "@/db/client";
import { categories, contentEntries, contentTypes, entryCategories, mediaAssets, pageSections, pages, websiteThemes, websites } from "@/db/schema";
import { activeWebsiteId, requireUser } from "@/server/guard";

export const dynamic = "force-dynamic";

export default async function PagePreview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const websiteId = await activeWebsiteId();
  if (!websiteId) notFound();
  const data = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId }, async (db) => {
    const [website] = await db.select().from(websites).where(eq(websites.id, websiteId)).limit(1);
    const [page] = await db.select().from(pages).where(and(eq(pages.id, id), eq(pages.websiteId, websiteId))).limit(1);
    if (!website || !page) return null;
    const [theme] = await db.select().from(websiteThemes).where(and(eq(websiteThemes.websiteId, websiteId), eq(websiteThemes.status, "draft"))).limit(1);
    const sections = await db.select().from(pageSections).where(eq(pageSections.pageId, page.id)).orderBy(asc(pageSections.sortOrder));
    const types = await db.select().from(contentTypes).where(eq(contentTypes.websiteId, websiteId));
    const entries = await db.select().from(contentEntries).where(eq(contentEntries.websiteId, websiteId));
    const links = await db.select().from(entryCategories).where(eq(entryCategories.websiteId, websiteId));
    const cats = await db.select().from(categories).where(eq(categories.websiteId, websiteId));
    const mediaRows = await db.select().from(mediaAssets).where(eq(mediaAssets.websiteId, websiteId));
    return { website, page, theme, sections, types, entries, links, cats, mediaRows };
  });
  if (!data) notFound();
  const typeSlug = new Map(data.types.map((type) => [type.id, type.slug]));
  const catById = new Map(data.cats.map((category) => [category.id, category]));
  return (
    <SiteFrame site={{ id: data.website.id, name: data.website.name, slug: data.website.slug, domain: data.website.domain, logoUrl: null, faviconUrl: null, theme: normalizeTheme(data.theme?.tokens), seo: emptySeo(), header: [], footer: [], mobile: [], services: [], contact: { email: "", phone: "" }, social: [] }}>
      <p className="site-container pt-4 text-xs uppercase tracking-[0.16em] opacity-60">Draft preview · {data.page.status}</p>
      <RenderSections
        preview
        returnTo={`/${data.page.slug}`}
        sections={data.sections.map((section) => ({ id: section.id, key: section.sectionKey, config: (section.config ?? {}) as Record<string, unknown> }))}
        entries={data.entries.map((entry) => ({
          id: entry.id,
          title: entry.title,
          slug: entry.slug,
          typeSlug: typeSlug.get(entry.contentTypeId) ?? "",
          values: (entry.values ?? {}) as Record<string, unknown>,
          categorySlugs: data.links.filter((link) => link.entryId === entry.id).map((link) => catById.get(link.categoryId)?.slug).filter((slug): slug is string => Boolean(slug)),
          categoryNames: [],
        }))}
        media={Object.fromEntries(data.mediaRows.map((asset) => [asset.id, { id: asset.id, url: mediaPath(asset.storageKey), alt: asset.alt, caption: asset.caption, width: asset.width, height: asset.height }]))}
      />
    </SiteFrame>
  );
}
