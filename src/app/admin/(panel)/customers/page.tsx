import { asc, eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { customers } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { saveCustomer } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) return <Title title="Customers" text="Choose a website first." />;
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => db.select().from(customers).where(eq(customers.websiteId, website.id)).orderBy(asc(customers.name)));
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Customers" text="A simple record for people this website has heard from." />
      <form action={saveCustomer} className="admin-card mb-6 grid gap-3 p-5 md:grid-cols-2">
        <input className="admin-input" name="name" placeholder="Name" required />
        <input className="admin-input" name="email" placeholder="Email" />
        <input className="admin-input" name="phone" placeholder="Phone" />
        <textarea className="admin-textarea" name="notes" placeholder="Notes" />
        <button className="admin-button" type="submit">Add customer</button>
      </form>
      <ul className="admin-card divide-y divide-[#efe8dc]">
        {rows.map((row) => <li key={row.id} className="px-4 py-3 text-sm">{row.name}<span className="block text-[#8a8175]">{row.email} {row.phone}</span></li>)}
      </ul>
    </>
  );
}
