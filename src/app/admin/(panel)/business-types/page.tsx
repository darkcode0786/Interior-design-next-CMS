import { asc } from "drizzle-orm";
import { notFound } from "next/navigation";
import { withContext } from "@/db/client";
import { businessTypes, themePresets, websites } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { deleteBusinessType, saveBusinessType } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Business types" };

export default async function BusinessTypesPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user } = await adminContext();
  if (!user.isPlatformAdmin) notFound();
  const data = await withContext({ userId: user.id, platform: true }, async (db) => {
    const types = await db.select().from(businessTypes).orderBy(asc(businessTypes.name));
    const presets = await db.select().from(themePresets).orderBy(asc(themePresets.name));
    const sites = await db.select().from(websites);
    return { types, presets, sites };
  });
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Business types" text="A business type is a preset: suggested sections, content types, categories, and a theme. It does not change how the site renders." />
      <form action={saveBusinessType} className="admin-card mb-6 grid gap-3 p-5">
        <label className="admin-label">Name<input className="admin-input" name="name" required /></label>
        <label className="admin-label">Slug<input className="admin-input" name="slug" /></label>
        <label className="admin-label">Description<textarea className="admin-textarea" name="description" /></label>
        <label className="admin-label">Default theme
          <select className="admin-select" name="themePresetId">{data.presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</select>
        </label>
        <label className="admin-label">Recommended categories, one per line<textarea className="admin-textarea" name="categories" /></label>
        <label className="admin-label">Default content types JSON<textarea className="admin-textarea min-h-28 font-mono text-xs" name="contentTypes" defaultValue="[]" /></label>
        <label className="admin-label">Default homepage sections JSON<textarea className="admin-textarea min-h-28 font-mono text-xs" name="sections" defaultValue="[]" /></label>
        <button className="admin-button justify-self-start" type="submit">Create business type</button>
      </form>
      <div className="grid gap-4">
        {data.types.map((type) => (
          <form key={type.id} action={saveBusinessType} className="admin-card grid gap-3 p-5">
            <input type="hidden" name="id" value={type.id} />
            <label className="admin-label">Name<input className="admin-input" name="name" defaultValue={type.name} /></label>
            <label className="admin-label">Slug<input className="admin-input" name="slug" defaultValue={type.slug} /></label>
            <label className="admin-label">Description<textarea className="admin-textarea" name="description" defaultValue={type.description} /></label>
            <label className="admin-label">Theme
              <select className="admin-select" name="themePresetId" defaultValue={type.defaultThemePresetId ?? ""}>{data.presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</select>
            </label>
            <label className="admin-label">Categories<textarea className="admin-textarea" name="categories" defaultValue={(type.recommendedCategories as string[]).join("\n")} /></label>
            <label className="admin-label">Content types<textarea className="admin-textarea min-h-28 font-mono text-xs" name="contentTypes" defaultValue={JSON.stringify(type.defaultContentTypes, null, 2)} /></label>
            <label className="admin-label">Sections<textarea className="admin-textarea min-h-28 font-mono text-xs" name="sections" defaultValue={JSON.stringify(type.defaultSections, null, 2)} /></label>
            <div className="flex gap-3">
              <button className="admin-button" type="submit">Save</button>
            </div>
            <p className="text-xs text-[#8a8175]">Used by {data.sites.filter((site) => site.businessTypeId === type.id).length} websites. Delete is refused while any website uses it.</p>
          </form>
        ))}
        {data.types.map((type) => (
          <form key={`${type.id}-delete`} action={deleteBusinessType}>
            <input type="hidden" name="id" value={type.id} />
            <button className="admin-button danger" type="submit">Delete {type.name}</button>
          </form>
        ))}
      </div>
    </>
  );
}
