import { eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { businessTypes, mediaAssets, seoMetadata } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { SeoFields } from "@/components/admin/dynamic-form";
import { applyDefaults, saveWebsite } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Site" };

export default async function WebsitesPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  const types = await withContext({ userId: user.id, platform: user.isPlatformAdmin }, async (db) => db.select().from(businessTypes));
  const current = website
    ? await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
      const [seo] = await db.select().from(seoMetadata).where(eq(seoMetadata.entityId, website.id));
      const media = await db.select().from(mediaAssets).where(eq(mediaAssets.websiteId, website.id));
      return { seo, media };
    })
    : null;
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Site" text="Name, domain, logo, and SEO for DreamsDesign." />
      {website && current ? (
          <form action={saveWebsite} className="admin-card grid gap-3 p-5">
            <h2 className="text-xl" style={{ fontFamily: "var(--admin-serif), serif" }}>Settings for {website.name}</h2>
            <label className="admin-label">Name<input className="admin-input" name="name" defaultValue={website.name} /></label>
            <label className="admin-label">Identifier<input className="admin-input" name="slug" defaultValue={website.slug} /></label>
            <label className="admin-label">Domain<input className="admin-input" name="domain" defaultValue={website.domain ?? ""} /></label>
            <label className="admin-label">Status
              <select className="admin-select" name="status" defaultValue={website.status}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select>
            </label>
            <label className="admin-label">Business type
              <select className="admin-select" name="businessTypeId" defaultValue={website.businessTypeId ?? ""}>
                {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
              </select>
            </label>
            <label className="admin-label">Logo
              <select className="admin-select" name="logoMediaId" defaultValue={website.logoMediaId ?? ""}><option value="">None</option>{current.media.map((item) => <option key={item.id} value={item.id}>{item.filename}</option>)}</select>
            </label>
            <label className="admin-label">Favicon
              <select className="admin-select" name="faviconMediaId" defaultValue={website.faviconMediaId ?? ""}><option value="">None</option>{current.media.map((item) => <option key={item.id} value={item.id}>{item.filename}</option>)}</select>
            </label>
            <SeoFields seo={current.seo} media={current.media.map((item) => ({ id: item.id, filename: item.filename }))} />
            <div className="flex gap-3">
              <button className="admin-button" type="submit">Save website</button>
            </div>
          </form>
        ) : <p>DreamsDesign is not available for this account.</p>}
      {website ? <form action={applyDefaults} className="mt-4"><button className="admin-button secondary" type="submit">Add any missing preset pieces</button></form> : null}
    </>
  );
}
