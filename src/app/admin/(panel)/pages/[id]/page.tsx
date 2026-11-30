import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { withContext } from "@/db/client";
import { mediaAssets, pageSections, pages, sectionDefinitions, seoMetadata } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { SeoFields } from "@/components/admin/dynamic-form";
import { PageBuilder } from "@/components/admin/page-builder";
import type { FormField } from "@/lib/fields";
import { deletePage, duplicatePage, savePage } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Edit page" };

export default async function PageEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; error?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) notFound();
  const data = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    const [page] = await db.select().from(pages).where(and(eq(pages.id, id), eq(pages.websiteId, website.id))).limit(1);
    if (!page) return null;
    const sections = await db.select().from(pageSections).where(eq(pageSections.pageId, page.id)).orderBy(asc(pageSections.sortOrder));
    const definitions = await db.select().from(sectionDefinitions).orderBy(asc(sectionDefinitions.name));
    const [seo] = await db.select().from(seoMetadata).where(and(eq(seoMetadata.entityType, "page"), eq(seoMetadata.entityId, page.id))).limit(1);
    const media = await db.select().from(mediaAssets).where(eq(mediaAssets.websiteId, website.id));
    return { page, sections, definitions, seo, media };
  });
  if (!data) notFound();
  const byKey = new Map(data.definitions.map((definition) => [definition.key, definition]));
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title={data.page.title} text="Reorder sections by dragging the label. Save each section after editing it." />
      <form action={savePage} className="admin-card mb-6 grid gap-3 p-5 md:grid-cols-2">
        <input type="hidden" name="pageId" value={data.page.id} />
        <label className="admin-label">Title<input className="admin-input" name="title" defaultValue={data.page.title} /></label>
        <label className="admin-label">Slug<input className="admin-input" name="slug" defaultValue={data.page.slug} /></label>
        <label className="admin-label">Status
          <select className="admin-select" name="status" defaultValue={data.page.status}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select>
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isHomepage" defaultChecked={data.page.isHomepage} /> Homepage</label>
        <div className="md:col-span-2"><SeoFields seo={data.seo} media={data.media.map((item) => ({ id: item.id, filename: item.filename }))} /></div>
        <button className="admin-button" type="submit">Save page</button>
      </form>
      <div className="mb-4 flex gap-3">
        <form action={duplicatePage}><input type="hidden" name="pageId" value={data.page.id} /><button className="admin-button secondary" type="submit">Duplicate</button></form>
        <form action={deletePage}><input type="hidden" name="pageId" value={data.page.id} /><button className="admin-button danger" type="submit">Delete</button></form>
        <a className="admin-button secondary" href={`/admin/preview/page/${data.page.id}`}>Preview</a>
      </div>
      <PageBuilder
        pageId={data.page.id}
        media={data.media.map((item) => ({ id: item.id, filename: item.filename }))}
        catalog={data.definitions.map((definition) => ({ key: definition.key, name: definition.name }))}
        sections={data.sections.map((section) => ({
          id: section.id,
          key: section.sectionKey,
          name: byKey.get(section.sectionKey)?.name ?? section.sectionKey,
          isVisible: section.isVisible,
          config: (section.config ?? {}) as Record<string, unknown>,
          fields: ((byKey.get(section.sectionKey)?.schema as { fields?: FormField[] } | null)?.fields ?? []),
        }))}
      />
    </>
  );
}
