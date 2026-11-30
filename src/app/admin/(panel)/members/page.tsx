import { sql } from "drizzle-orm";
import { rowsOf, withContext } from "@/db/client";
import { Banner, Title } from "@/components/admin/banner";
import { addMember, createUser, removeMember } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Members" };

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) return <Title title="Members" text="Choose a website first." />;
  const members = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    return rowsOf<{ membership_id: string; email: string; name: string; role_slug: string }>(db, sql`select membership_id, email, name, role_slug from member_directory(${website.id}::uuid)`);
  });
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Members" text="Owner, editor, and viewer are roles stored in the database. A viewer can open the admin and cannot change content." />
      <ul className="admin-card mb-6 divide-y divide-[#efe8dc]">
        {members.map((member) => (
          <li key={member.membership_id} className="flex items-center justify-between px-4 py-3 text-sm">
            <span>{member.name}<span className="block text-[#8a8175]">{member.email} · {member.role_slug}</span></span>
            <form action={removeMember}><input type="hidden" name="id" value={member.membership_id} /><button className="admin-button danger" type="submit">Remove</button></form>
          </li>
        ))}
      </ul>
      <form action={addMember} className="admin-card grid gap-3 p-5 md:grid-cols-3">
        <input className="admin-input" type="email" name="email" placeholder="Existing email" required />
        <select className="admin-select" name="role"><option value="editor">Editor</option><option value="owner">Owner</option><option value="viewer">Viewer</option></select>
        <button className="admin-button" type="submit">Add member</button>
      </form>
      {user.isPlatformAdmin ? (
        <form action={createUser} className="admin-card mt-4 grid gap-3 p-5 md:grid-cols-2">
          <h2 className="md:col-span-2 text-xl" style={{ fontFamily: "var(--admin-serif), serif" }}>New account</h2>
          <input type="hidden" name="websiteId" value={website.id} />
          <input className="admin-input" name="name" placeholder="Name" />
          <input className="admin-input" type="email" name="email" placeholder="Email" required />
          <input className="admin-input" type="password" name="password" placeholder="Temporary password" required />
          <select className="admin-select" name="role"><option value="editor">Editor</option><option value="owner">Owner</option><option value="viewer">Viewer</option></select>
          <button className="admin-button" type="submit">Create and add</button>
        </form>
      ) : null}
    </>
  );
}
