import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { withContext } from "@/db/client";
import { pages } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { createPage } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Pages" };

export default async function PagesPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) return <Title title="Pages" text="Choose a website first." />;
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    return db.select().from(pages).where(eq(pages.websiteId, website.id)).orderBy(asc(pages.title));
  });
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Pages" text="Pages are ordered sections. The sections are approved components with settings, never raw HTML." />
      <form action={createPage} className="mb-6 flex flex-wrap gap-3">
        <input className="admin-input max-w-xs" name="title" placeholder="Page title" required />
        <input className="admin-input max-w-xs" name="slug" placeholder="slug" />
        <button className="admin-button" type="submit">Create page</button>
      </form>
      <ul className="admin-card divide-y divide-[#efe8dc]">
        {rows.map((page) => (
          <li key={page.id} className="flex items-center justify-between px-4 py-3 text-sm">
            <span>{page.title}<span className="block text-[#8a8175]">/{page.isHomepage ? "" : page.slug} · {page.status}</span></span>
            <Link href={`/admin/pages/${page.id}`}>Edit</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
