import { eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { mediaAssets, mediaUsages } from "@/db/schema";
import { mediaPath } from "@/lib/storage";
import { Banner, Title } from "@/components/admin/banner";
import { deleteMedia, updateMedia, uploadMedia } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Media" };

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string; q?: string; type?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) return <Title title="Media" text="Choose a website first." />;
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    const assets = await db.select().from(mediaAssets).where(eq(mediaAssets.websiteId, website.id));
    const usages = await db.select().from(mediaUsages).where(eq(mediaUsages.websiteId, website.id));
    return { assets, usages };
  });
  const needle = (query.q ?? "").toLowerCase();
  const filtered = rows.assets.filter((asset) => {
    const kind = query.type === "document" ? !asset.mimeType.startsWith("image/") : query.type === "image" ? asset.mimeType.startsWith("image/") : true;
    const text = `${asset.filename} ${asset.alt} ${asset.caption}`.toLowerCase();
    return kind && (!needle || text.includes(needle));
  });
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Media" text="Files stay with this website. Raster images and PDFs only — SVG and scripts are refused." />
      <form className="mb-4 flex flex-wrap gap-2" method="get">
        <input className="admin-input max-w-xs" name="q" defaultValue={query.q ?? ""} placeholder="Search" />
        <select className="admin-select max-w-40" name="type" defaultValue={query.type ?? ""}><option value="">All</option><option value="image">Images</option><option value="document">Documents</option></select>
        <button className="admin-button secondary" type="submit">Filter</button>
      </form>
      <form action={uploadMedia} className="admin-card mb-6 grid gap-3 p-5 md:grid-cols-4">
        <input className="admin-input" type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" required />
        <input className="admin-input" name="alt" placeholder="Alt text" />
        <input className="admin-input" name="caption" placeholder="Caption" />
        <button className="admin-button" type="submit">Upload</button>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((asset) => {
          const used = rows.usages.filter((usage) => usage.mediaId === asset.id).length;
          return (
            <article key={asset.id} className="admin-card p-3">
              {asset.mimeType.startsWith("image/") ? <img src={mediaPath(asset.storageKey)} alt={asset.alt} className="aspect-[4/3] w-full object-cover" /> : <div className="grid aspect-[4/3] place-items-center bg-[#f4f1eb] text-sm">PDF</div>}
              <form action={updateMedia} className="mt-3 grid gap-2">
                <input type="hidden" name="id" value={asset.id} />
                <p className="truncate text-xs text-[#8a8175]">{asset.filename} · {asset.width ?? "–"}×{asset.height ?? "–"} · used {used}</p>
                <input className="admin-input" name="alt" defaultValue={asset.alt} placeholder="Alt" />
                <input className="admin-input" name="caption" defaultValue={asset.caption} placeholder="Caption" />
                <input className="admin-input" type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" />
                <button className="admin-button secondary" type="submit">Update / replace</button>
              </form>
              <form action={deleteMedia}><input type="hidden" name="id" value={asset.id} /><button className="admin-button danger mt-2" type="submit" disabled={used > 0}>Delete unused</button></form>
            </article>
          );
        })}
      </div>
    </>
  );
}
