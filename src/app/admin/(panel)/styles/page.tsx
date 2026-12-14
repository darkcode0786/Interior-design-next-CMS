import { and, eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { mediaAssets, pageSections, pages } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { deleteStyle, uploadStyle } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Styles" };

export default async function StylesPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) return <Title title="Styles" text="The site is not ready." />;
  const images = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    const [page] = await db.select().from(pages).where(and(eq(pages.websiteId, website.id), eq(pages.slug, "styles"))).limit(1);
    if (!page) return [];
    const [section] = await db.select().from(pageSections).where(and(eq(pageSections.pageId, page.id), eq(pageSections.sectionKey, "gallery"))).limit(1);
    const ids = Array.isArray((section?.config as { images?: unknown } | undefined)?.images)
      ? ((section?.config as { images: unknown[] }).images).map(String)
      : [];
    if (!ids.length) return [];
    const assets = await db.select().from(mediaAssets).where(eq(mediaAssets.websiteId, website.id));
    const byId = new Map(assets.map((asset) => [asset.id, asset]));
    return ids.map((id) => byId.get(id)).filter((asset): asset is NonNullable<typeof asset> => Boolean(asset));
  });
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Styles" text="Upload a style image or delete one. These are the photos on the Styles page." />
      <form action={uploadStyle} className="admin-card mb-6 grid gap-3 p-5 md:grid-cols-[1fr_1fr_auto]">
        <input className="admin-input" name="title" placeholder="Image name" />
        <input className="admin-input" type="file" name="file" accept="image/*" required />
        <button className="admin-button" type="submit">Upload</button>
      </form>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((image) => (
          <li key={image.id} className="admin-card p-3">
            <img src={`/media/file/${image.storageKey}`} alt={image.alt} className="aspect-square w-full object-cover" />
            <div className="mt-3 flex items-center justify-between text-sm">
              <span>{image.alt || image.filename}</span>
              <form action={deleteStyle}><input type="hidden" name="mediaId" value={image.id} /><button className="text-[#8a3d32]" type="submit">Delete</button></form>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
