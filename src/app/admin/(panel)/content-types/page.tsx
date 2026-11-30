import Link from "next/link";
import { Banner, Title } from "@/components/admin/banner";
import { saveContentType } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Content types" };

export default async function ContentTypesPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { contentTypes } = await adminContext();
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Content types" text="Products, services, projects, or something you name yourself. Fields are rows, not new database columns." />
      <form action={saveContentType} className="admin-card mb-6 grid gap-3 p-5 md:grid-cols-2">
        <label className="admin-label">Name<input className="admin-input" name="name" required /></label>
        <label className="admin-label">Slug<input className="admin-input" name="slug" placeholder="projects" /></label>
        <label className="admin-label md:col-span-2">Description<textarea className="admin-textarea" name="description" /></label>
        <label className="admin-label">Icon
          <select className="admin-select" name="icon"><option value="folder">Folder</option><option value="layout">Layout</option><option value="briefcase">Briefcase</option><option value="box">Box</option><option value="users">People</option><option value="star">Star</option></select>
        </label>
        <label className="admin-label">List layout
          <select className="admin-select" name="listLayout"><option value="grid">Grid</option><option value="editorial">Editorial</option><option value="list">List</option></select>
        </label>
        <label className="admin-label">Image field key<input className="admin-input" name="imageField" defaultValue="image" /></label>
        <label className="admin-label">Excerpt field key<input className="admin-input" name="excerptField" defaultValue="summary" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publicListing" defaultChecked /> Public listing</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="supportsSeo" defaultChecked /> SEO</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="supportsPublishing" defaultChecked /> Draft / publish</label>
        <button className="admin-button md:col-span-2 justify-self-start" type="submit">Create content type</button>
      </form>
      <ul className="admin-card divide-y divide-[#efe8dc]">
        {contentTypes.map((type) => (
          <li key={type.id} className="flex items-center justify-between px-4 py-3 text-sm">
            <span>{type.name}<span className="block text-[#8a8175]">/{type.slug}</span></span>
            <span className="flex gap-4"><Link href={`/admin/content/${type.slug}`}>Entries</Link><Link href={`/admin/content-types/${type.id}`}>Fields</Link></span>
          </li>
        ))}
      </ul>
    </>
  );
}
