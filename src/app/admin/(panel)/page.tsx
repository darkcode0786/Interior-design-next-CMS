import { count, eq } from "drizzle-orm";
import Link from "next/link";
import { withContext } from "@/db/client";
import { contentEntries, enquiries, mediaAssets, pages } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Overview" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) {
    return (
      <>
        <Banner notice={query.notice} error={query.error} />
        <Title title={`Hello, ${user.name}`} text="Choose a website in the sidebar, or create one. Every record you add belongs to that website only." />
        <Link className="admin-button" href="/admin/websites">Websites</Link>
      </>
    );
  }
  const totals = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    const [pageCount] = await db.select({ value: count() }).from(pages).where(eq(pages.websiteId, website.id));
    const [entryCount] = await db.select({ value: count() }).from(contentEntries).where(eq(contentEntries.websiteId, website.id));
    const [mediaCount] = await db.select({ value: count() }).from(mediaAssets).where(eq(mediaAssets.websiteId, website.id));
    const [enquiryCount] = await db.select({ value: count() }).from(enquiries).where(eq(enquiries.websiteId, website.id));
    return { pages: pageCount?.value ?? 0, entries: entryCount?.value ?? 0, media: mediaCount?.value ?? 0, enquiries: enquiryCount?.value ?? 0 };
  });
  const cards = [
    ["Pages", totals.pages, "/admin/pages"],
    ["Entries", totals.entries, "/admin/content-types"],
    ["Media", totals.media, "/admin/media"],
    ["Enquiries", totals.enquiries, "/admin/enquiries"],
  ];
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title={website.name} text={`${website.status} · ${website.domain || website.slug}. Content, theme, and navigation for this website stay separate from every other one.`} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value, href]) => (
          <Link key={label} href={String(href)} className="admin-card p-5">
            <p className="text-xs uppercase tracking-[0.16em] text-[#8a8175]">{label}</p>
            <p className="mt-3 text-4xl" style={{ fontFamily: "var(--admin-serif), serif" }}>{value}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
