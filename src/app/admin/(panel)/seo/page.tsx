import { eq } from "drizzle-orm";
import Link from "next/link";
import { withContext } from "@/db/client";
import { contentEntries, contentTypes, pages, seoMetadata } from "@/db/schema";
import { Title } from "@/components/admin/banner";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "SEO" };

export default async function SeoPage() {
  const { user, website } = await adminContext();
  if (!website) return <Title title="SEO" text="Choose a website first." />;
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    const seo = await db.select().from(seoMetadata).where(eq(seoMetadata.websiteId, website.id));
    const sitePages = await db.select().from(pages).where(eq(pages.websiteId, website.id));
    const entries = await db.select().from(contentEntries).where(eq(contentEntries.websiteId, website.id));
    const types = await db.select().from(contentTypes).where(eq(contentTypes.websiteId, website.id));
    return { seo, sitePages, entries, types };
  });
  const byEntity = new Map(rows.seo.map((row) => [`${row.entityType}:${row.entityId}`, row]));
  const typeSlug = new Map(rows.types.map((type) => [type.id, type.slug]));
  return (
    <>
      <Title title="SEO" text="Indexable URLs are published pages and entries whose robots setting allows indexing. Edit the fields on the website, page, or entry." />
      <Link className="admin-button mb-4" href="/admin/websites">Website defaults</Link>
      <table className="admin-card w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-[0.14em] text-[#8a8175]"><tr><th className="p-3">Record</th><th>Status</th><th>Index</th><th></th></tr></thead>
        <tbody>
          {rows.sitePages.map((page) => {
            const seo = byEntity.get(`page:${page.id}`);
            return <tr key={page.id} className="border-t border-[#efe8dc]"><td className="p-3">{page.title}</td><td>{page.status}</td><td>{seo?.robotsIndex === false ? "noindex" : "index"}</td><td><Link href={`/admin/pages/${page.id}`}>Edit</Link></td></tr>;
          })}
          {rows.entries.map((entry) => {
            const seo = byEntity.get(`content_entry:${entry.id}`);
            return <tr key={entry.id} className="border-t border-[#efe8dc]"><td className="p-3">{entry.title}</td><td>{entry.status}</td><td>{seo?.robotsIndex === false ? "noindex" : "index"}</td><td><Link href={`/admin/content/${typeSlug.get(entry.contentTypeId)}/${entry.id}`}>Edit</Link></td></tr>;
          })}
        </tbody>
      </table>
    </>
  );
}
