import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { withContext } from "@/db/client";
import { contentFields, contentTypes, seoMetadata } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { SeoFields } from "@/components/admin/dynamic-form";
import { FIELD_TYPES } from "@/lib/fields";
import { deleteContentType, deleteField, moveField, saveContentType, saveField } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Content type" };

export default async function ContentTypeEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; error?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const { user, website, contentTypes: siteTypes } = await adminContext();
  if (!website) notFound();
  const data = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    const [type] = await db.select().from(contentTypes).where(and(eq(contentTypes.id, id), eq(contentTypes.websiteId, website.id))).limit(1);
    if (!type) return null;
    const fields = await db.select().from(contentFields).where(eq(contentFields.contentTypeId, type.id)).orderBy(asc(contentFields.displayOrder));
    const [seo] = await db.select().from(seoMetadata).where(and(eq(seoMetadata.entityType, "content_type"), eq(seoMetadata.entityId, type.id))).limit(1);
    return { type, fields, seo };
  });
  if (!data) notFound();
  const display = (data.type.displaySettings ?? {}) as { publicListing?: boolean; listLayout?: string; imageField?: string; excerptField?: string };
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title={data.type.name} text="Add a field here and it is stored as a definition. Entry values stay in one JSON document." />
      <form action={saveContentType} className="admin-card mb-6 grid gap-3 p-5 md:grid-cols-2">
        <input type="hidden" name="id" value={data.type.id} />
        <label className="admin-label">Name<input className="admin-input" name="name" defaultValue={data.type.name} /></label>
        <label className="admin-label">Slug<input className="admin-input" name="slug" defaultValue={data.type.slug} /></label>
        <label className="admin-label md:col-span-2">Description<textarea className="admin-textarea" name="description" defaultValue={data.type.description} /></label>
        <label className="admin-label">Image field<input className="admin-input" name="imageField" defaultValue={display.imageField || "image"} /></label>
        <label className="admin-label">Excerpt field<input className="admin-input" name="excerptField" defaultValue={display.excerptField || "summary"} /></label>
        <label className="admin-label">List layout
          <select className="admin-select" name="listLayout" defaultValue={display.listLayout || "grid"}><option value="grid">Grid</option><option value="editorial">Editorial</option><option value="list">List</option></select>
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publicListing" defaultChecked={display.publicListing !== false} /> Public listing</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="supportsSeo" defaultChecked={data.type.supportsSeo} /> SEO</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="supportsPublishing" defaultChecked={data.type.supportsPublishing} /> Publishing</label>
        <div className="md:col-span-2"><SeoFields seo={data.seo} media={[]} /></div>
        <button className="admin-button" type="submit">Save type</button>
      </form>
      <form action={deleteContentType} className="mb-6"><input type="hidden" name="id" value={data.type.id} /><button className="admin-button danger" type="submit">Delete type</button></form>
      <div className="grid gap-3">
        {data.fields.map((field) => (
          <form key={field.id} action={saveField} className="admin-card grid gap-3 p-4 md:grid-cols-3">
            <input type="hidden" name="id" value={field.id} />
            <input type="hidden" name="contentTypeId" value={data.type.id} />
            <label className="admin-label">Label<input className="admin-input" name="label" defaultValue={field.label} /></label>
            <label className="admin-label">Key<input className="admin-input" name="key" defaultValue={field.key} /></label>
            <label className="admin-label">Type
              <select className="admin-select" name="fieldType" defaultValue={field.fieldType}>{FIELD_TYPES.map((type) => <option key={type}>{type}</option>)}</select>
            </label>
            <label className="admin-label md:col-span-3">Help<textarea className="admin-textarea" name="description" defaultValue={field.description} /></label>
            <label className="admin-label">Placeholder<input className="admin-input" name="placeholder" defaultValue={field.placeholder} /></label>
            <label className="admin-label">Options, one per line, Label|value<textarea className="admin-textarea" name="options" defaultValue={((field.settings as { options?: { label: string; value: string }[] } | null)?.options ?? []).map((option) => `${option.label}|${option.value}`).join("\n")} /></label>
            <label className="admin-label">Related content type
              <select className="admin-select" name="contentTypeSlug" defaultValue={(field.settings as { contentTypeSlug?: string } | null)?.contentTypeSlug ?? ""}>
                <option value="">None</option>
                {siteTypes.map((type) => <option key={type.id} value={type.slug}>{type.name}</option>)}
              </select>
            </label>
            <label className="admin-label">Show when field<input className="admin-input" name="visibilityField" defaultValue={(field.visibility as { field?: string } | null)?.field ?? ""} /></label>
            <label className="admin-label">equals<input className="admin-input" name="visibilityEquals" defaultValue={(field.visibility as { equals?: string } | null)?.equals ?? ""} /></label>
            <label className="admin-label">Inside repeater
              <select className="admin-select" name="parentFieldId" defaultValue={field.parentFieldId ?? ""}>
                <option value="">Top level</option>
                {data.fields.filter((parent) => parent.fieldType === "repeater" || parent.fieldType === "group").map((parent) => <option key={parent.id} value={parent.id}>{parent.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="required" defaultChecked={field.required} /> Required</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="searchable" defaultChecked={field.searchable} /> Searchable</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="multiple" defaultChecked={(field.settings as { multiple?: boolean } | null)?.multiple === true} /> Multiple</label>
            <div className="flex gap-2 md:col-span-3">
              <button className="admin-button" type="submit">Update field</button>
            </div>
          </form>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {data.fields.map((field) => (
          <div key={field.id} className="flex gap-2">
            <form action={moveField}><input type="hidden" name="contentTypeId" value={data.type.id} /><input type="hidden" name="id" value={field.id} /><input type="hidden" name="direction" value="up" /><button className="admin-button secondary" type="submit">{field.label} up</button></form>
            <form action={deleteField}><input type="hidden" name="contentTypeId" value={data.type.id} /><input type="hidden" name="id" value={field.id} /><button className="admin-button danger" type="submit">Delete {field.key}</button></form>
          </div>
        ))}
      </div>
      <form action={saveField} className="admin-card mt-6 grid gap-3 p-5 md:grid-cols-3">
        <input type="hidden" name="contentTypeId" value={data.type.id} />
        <h2 className="md:col-span-3 text-xl" style={{ fontFamily: "var(--admin-serif), serif" }}>New field</h2>
        <label className="admin-label">Label<input className="admin-input" name="label" required /></label>
        <label className="admin-label">Key<input className="admin-input" name="key" placeholder="summary" /></label>
        <label className="admin-label">Type<select className="admin-select" name="fieldType">{FIELD_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="required" /> Required</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="searchable" /> Searchable</label>
        <button className="admin-button" type="submit">Add field</button>
      </form>
    </>
  );
}
