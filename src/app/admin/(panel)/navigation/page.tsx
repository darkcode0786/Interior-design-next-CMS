import { and, asc, eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { categories, contentEntries, navigationItems, navigationMenus, pages } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { deleteMenuItem, moveMenuItem, saveMenuItem } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Navigation" };

export default async function NavigationPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) return <Title title="Navigation" text="Choose a website first." />;
  const data = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    const menus = await db.select().from(navigationMenus).where(eq(navigationMenus.websiteId, website.id));
    const items = await db.select().from(navigationItems).where(eq(navigationItems.websiteId, website.id)).orderBy(asc(navigationItems.sortOrder));
    const sitePages = await db.select().from(pages).where(eq(pages.websiteId, website.id)).orderBy(asc(pages.title));
    const cats = await db.select().from(categories).where(eq(categories.websiteId, website.id));
    const entries = await db.select().from(contentEntries).where(and(eq(contentEntries.websiteId, website.id), eq(contentEntries.status, "published")));
    return { menus, items, sitePages, cats, entries };
  });
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Navigation" text="Header, footer, and mobile menus. Dropdowns are one level deep." />
      <div className="grid gap-6">
        {data.menus.map((menu) => {
          const items = data.items.filter((item) => item.menuId === menu.id);
          return (
            <section key={menu.id} className="admin-card p-5">
              <h2 className="text-2xl capitalize" style={{ fontFamily: "var(--admin-serif), serif" }}>{menu.location}</h2>
              <ul className="mt-4 grid gap-2">
                {items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#efe8dc] py-2 text-sm">
                    <span>{item.parentId ? "↳ " : ""}{item.label} · {item.linkType}</span>
                    <span className="flex gap-2">
                      <form action={moveMenuItem}><input type="hidden" name="menuId" value={menu.id} /><input type="hidden" name="id" value={item.id} /><input type="hidden" name="direction" value="up" /><button className="admin-button secondary" type="submit">Up</button></form>
                      <form action={deleteMenuItem}><input type="hidden" name="id" value={item.id} /><button className="admin-button danger" type="submit">Delete</button></form>
                    </span>
                  </li>
                ))}
              </ul>
              <form action={saveMenuItem} className="mt-4 grid gap-3 md:grid-cols-2">
                <input type="hidden" name="menuId" value={menu.id} />
                <input className="admin-input" name="label" placeholder="Label" required />
                <select className="admin-select" name="linkType" defaultValue="page">
                  <option value="page">Page</option>
                  <option value="category">Category</option>
                  <option value="content">Entry</option>
                  <option value="url">URL</option>
                </select>
                <select className="admin-select" name="pageId"><option value="">Page</option>{data.sitePages.map((page) => <option key={page.id} value={page.id}>{page.title}</option>)}</select>
                <select className="admin-select" name="categoryId"><option value="">Category</option>{data.cats.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
                <select className="admin-select" name="contentEntryId"><option value="">Entry</option>{data.entries.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</select>
                <input className="admin-input" name="url" placeholder="https:// or /path" />
                <select className="admin-select" name="parentId"><option value="">Top level</option>{items.filter((item) => !item.parentId).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isVisible" defaultChecked /> Visible</label>
                <button className="admin-button" type="submit">Add item</button>
              </form>
            </section>
          );
        })}
      </div>
    </>
  );
}
