import { desc, eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { activityLogs } from "@/db/schema";
import { Title } from "@/components/admin/banner";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Activity" };

export default async function ActivityPage() {
  const { user, website } = await adminContext();
  if (!website) return <Title title="Activity" text="Choose a website first." />;
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    return db.select().from(activityLogs).where(eq(activityLogs.websiteId, website.id)).orderBy(desc(activityLogs.createdAt)).limit(80);
  });
  return (
    <>
      <Title title="Activity" text="A short log of structural changes. It is the start of a revision history, not the history itself." />
      <ul className="admin-card divide-y divide-[#efe8dc] text-sm">
        {rows.map((row) => <li key={row.id} className="px-4 py-3">{row.action}<span className="block text-[#8a8175]">{row.entityType} · {row.createdAt.toISOString()}</span></li>)}
      </ul>
    </>
  );
}
