import { asc, eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { categories } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { deleteCategory, saveCategory } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Categories" };

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website, contentTypes } = await adminContext();
  if (!website) return <Title title="Categories" text="Choose a website first." />;
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    return db.select().from(categories).where(eq(categories.websiteId, website.id)).orderBy(asc(categories.sortOrder));
  });
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Categories" text="Categories are per website. Nothing here assumes an interior, factory, or salon catalogue." />
      <form action={saveCategory} className="admin-card mb-6 grid gap-3 p-5 md:grid-cols-2">
        <label className="admin-label">Name<input className="admin-input" name="name" required /></label>
        <label className="admin-label">Slug<input className="admin-input" name="slug" /></label>
        <label className="admin-label md:col-span-2">Description<textarea className="admin-textarea" name="description" /></label>
        <label className="admin-label">Content type
          <select className="admin-select" name="contentTypeId"><option value="">Any</option>{contentTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select>
        </label>
        <label className="admin-label">Parent
          <select className="admin-select" name="parentId"><option value="">None</option>{rows.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select>
        </label>
        <button className="admin-button" type="submit">Add category</button>
      </form>
      <ul className="grid gap-3">
        {rows.map((row) => (
          <li key={row.id} className="admin-card flex items-center justify-between p-4 text-sm">
            <form action={saveCategory} className="grid flex-1 gap-2 md:grid-cols-4">
              <input type="hidden" name="id" value={row.id} />
              <input className="admin-input" name="name" defaultValue={row.name} />
              <input className="admin-input" name="slug" defaultValue={row.slug} />
              <select className="admin-select" name="contentTypeId" defaultValue={row.contentTypeId ?? ""}><option value="">Any</option>{contentTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select>
              <button className="admin-button" type="submit">Save</button>
            </form>
            <form action={deleteCategory}><input type="hidden" name="id" value={row.id} /><button className="admin-button danger ml-3" type="submit">Delete</button></form>
          </li>
        ))}
      </ul>
    </>
  );
}
