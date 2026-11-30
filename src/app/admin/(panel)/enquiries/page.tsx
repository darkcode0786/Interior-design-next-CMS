import { desc, eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { enquiries } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { saveCustomer, updateEnquiry } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Enquiries" };

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) return <Title title="Enquiries" text="Choose a website first." />;
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    return db.select().from(enquiries).where(eq(enquiries.websiteId, website.id)).orderBy(desc(enquiries.createdAt));
  });
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Enquiries" text="Sent from the contact section of this website only." />
      <div className="grid gap-3">
        {rows.map((row) => (
          <article key={row.id} className="admin-card p-4 text-sm">
            <p className="font-medium">{row.name} · {row.email}</p>
            <p className="mt-2 whitespace-pre-line text-[#5c564e]">{row.message}</p>
            <p className="mt-2 text-xs text-[#8a8175]">{row.status} · {row.sourcePath}</p>
            <div className="mt-3 flex gap-2">
              <form action={updateEnquiry}><input type="hidden" name="id" value={row.id} /><input type="hidden" name="status" value="read" /><button className="admin-button secondary" type="submit">Mark read</button></form>
              <form action={saveCustomer}><input type="hidden" name="name" value={row.name} /><input type="hidden" name="email" value={row.email} /><input type="hidden" name="phone" value={row.phone} /><input type="hidden" name="notes" value={row.message} /><button className="admin-button" type="submit">Save as customer</button></form>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
