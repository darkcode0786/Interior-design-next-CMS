import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { withContext } from "@/db/client";
import { contentEntries, contentTypes } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Entries" };

export default async function EntriesPage({ params, searchParams }: { params: Promise<{ typeSlug: string }>; searchParams: Promise<{ notice?: string; error?: string }> }) {
  const { typeSlug } = await params;
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) notFound();
  const data = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    const [type] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, website.id), eq(contentTypes.slug, typeSlug))).limit(1);
    if (!type) return null;
    const entries = await db.select().from(contentEntries).where(eq(contentEntries.contentTypeId, type.id)).orderBy(desc(contentEntries.updatedAt));
    return { type, entries };
  });
  if (!data) notFound();
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title={data.type.name} text={data.type.description || "Entries of this type belong only to the active website."} />
      <Link className="admin-button mb-4" href={`/admin/content/${typeSlug}/new`}>New entry</Link>
      <ul className="admin-card divide-y divide-[#efe8dc]">
        {data.entries.map((entry) => (
          <li key={entry.id} className="flex items-center justify-between px-4 py-3 text-sm">
            <span>{entry.title}<span className="block text-[#8a8175]">{entry.status}</span></span>
            <Link href={`/admin/content/${typeSlug}/${entry.id}`}>Edit</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
