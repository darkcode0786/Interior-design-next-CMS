import { asc } from "drizzle-orm";
import { notFound } from "next/navigation";
import { withContext } from "@/db/client";
import { sectionDefinitions } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { syncSections } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Section catalog" };

export default async function SectionsPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user } = await adminContext();
  if (!user.isPlatformAdmin) notFound();
  const rows = await withContext({ userId: user.id, platform: true }, async (db) => db.select().from(sectionDefinitions).orderBy(asc(sectionDefinitions.name)));
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Section catalog" text="These are the only section types the renderer will draw. Adding a visual type means a React component plus a catalog entry. Sync copies the code catalog into the database." />
      <form action={syncSections} className="mb-6"><button className="admin-button" type="submit">Sync catalog from code</button></form>
      <ul className="admin-card divide-y divide-[#efe8dc]">
        {rows.map((row) => (
          <li key={row.id} className="px-4 py-3 text-sm">
            <p className="font-medium">{row.name}<span className="text-[#8a8175]"> · {row.key}</span></p>
            <p className="text-[#5c564e]">{row.description}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
