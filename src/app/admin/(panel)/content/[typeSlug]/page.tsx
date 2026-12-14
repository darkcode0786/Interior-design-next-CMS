import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { withContext } from "@/db/client";
import { contentEntries, contentTypes } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { deleteEntry, uploadProject } from "@/server/actions/manage";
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
      <Title title={data.type.name} text={typeSlug === "projects" ? "Upload a project photo, or delete one from the site." : typeSlug === "service-areas" ? "A location page is one service in one city." : "Add a service, then open it to edit the text and image."} />
      {typeSlug === "projects" ? (
        <form action={uploadProject} className="admin-card mb-6 grid gap-3 p-5 md:grid-cols-[1fr_1fr_auto]">
          <input className="admin-input" name="title" placeholder="Project title" required />
          <input className="admin-input" type="file" name="file" accept="image/*" required />
          <button className="admin-button" type="submit">Upload</button>
        </form>
      ) : <Link className="admin-button mb-4" href={`/admin/content/${typeSlug}/new`}>{typeSlug === "service-areas" ? "Add location" : "Add service"}</Link>}
      <ul className="admin-card divide-y divide-[#efe8dc]">
        {data.entries.map((entry) => (
          <li key={entry.id} className="flex items-center justify-between px-4 py-3 text-sm">
            <span>{entry.title}<span className="block text-[#8a8175]">{entry.status}</span></span>
            <span className="flex gap-4">
              <Link href={`/admin/content/${typeSlug}/${entry.id}`}>Edit</Link>
              <form action={deleteEntry}><input type="hidden" name="typeSlug" value={typeSlug} /><input type="hidden" name="entryId" value={entry.id} /><button className="text-sm text-[#8a3d32]" type="submit">Delete</button></form>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
