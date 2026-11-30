import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { withContext } from "@/db/client";
import { categories, contentEntries, contentFields, contentTypes, entryCategories, mediaAssets, seoMetadata } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { DynamicFormFields, SeoFields } from "@/components/admin/dynamic-form";
import { toFormFields, type FieldDefinition } from "@/lib/fields";
import { deleteEntry, saveEntry } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Entry" };

export default async function EntryEditor({ params, searchParams }: { params: Promise<{ typeSlug: string; entryId: string }>; searchParams: Promise<{ notice?: string; error?: string }> }) {
  const { typeSlug, entryId } = await params;
  const query = await searchParams;
  const { user, website, contentTypes: siteTypes } = await adminContext();
  if (!website) notFound();
  const data = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    const [type] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, website.id), eq(contentTypes.slug, typeSlug))).limit(1);
    if (!type) return null;
    const fields = await db.select().from(contentFields).where(eq(contentFields.contentTypeId, type.id)).orderBy(asc(contentFields.displayOrder));
    const entry = entryId === "new" ? null : (await db.select().from(contentEntries).where(and(eq(contentEntries.id, entryId), eq(contentEntries.websiteId, website.id))).limit(1))[0];
    if (entryId !== "new" && !entry) return null;
    const cats = await db.select().from(categories).where(eq(categories.websiteId, website.id)).orderBy(asc(categories.sortOrder));
    const selected = entry ? await db.select().from(entryCategories).where(eq(entryCategories.entryId, entry.id)) : [];
    const [seo] = entry ? await db.select().from(seoMetadata).where(and(eq(seoMetadata.entityType, "content_entry"), eq(seoMetadata.entityId, entry.id))).limit(1) : [];
    const media = await db.select().from(mediaAssets).where(eq(mediaAssets.websiteId, website.id));
    const related: Record<string, { id: string; label: string }[]> = {};
    for (const field of fields) {
      const slug = (field.settings as { contentTypeSlug?: string } | null)?.contentTypeSlug;
      if (field.fieldType === "relationship" && slug) {
        const match = siteTypes.find((item) => item.slug === slug);
        if (!match) continue;
        const rows = await db.select().from(contentEntries).where(eq(contentEntries.contentTypeId, match.id));
        related[field.key] = rows.map((row) => ({ id: row.id, label: row.title }));
      }
    }
    return { type, fields, entry, cats, selected: new Set(selected.map((row) => row.categoryId)), seo, media, related };
  });
  if (!data) notFound();
  const definitions: FieldDefinition[] = data.fields.map((field) => ({
    id: field.id,
    key: field.key,
    label: field.label,
    fieldType: field.fieldType,
    required: field.required,
    description: field.description,
    placeholder: field.placeholder,
    visibility: field.visibility as FieldDefinition["visibility"],
    settings: field.settings as FieldDefinition["settings"],
    parentFieldId: field.parentFieldId,
    displayOrder: field.displayOrder,
    searchable: field.searchable,
  }));
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title={data.entry?.title || `New ${data.type.name}`} />
      <form action={saveEntry} className="admin-card grid gap-4 p-5">
        <input type="hidden" name="typeSlug" value={typeSlug} />
        <input type="hidden" name="entryId" value={data.entry?.id ?? ""} />
        <label className="admin-label">Title<input className="admin-input" name="title" defaultValue={data.entry?.title ?? ""} required /></label>
        <label className="admin-label">Slug<input className="admin-input" name="slug" defaultValue={data.entry?.slug ?? ""} /></label>
        {data.type.supportsPublishing ? (
          <label className="admin-label">Status
            <select className="admin-select" name="status" defaultValue={data.entry?.status ?? "draft"}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select>
          </label>
        ) : null}
        <DynamicFormFields
          fields={toFormFields(definitions)}
          initial={(data.entry?.values ?? {}) as Record<string, unknown>}
          media={data.media.map((item) => ({ id: item.id, filename: item.filename }))}
          choices={data.related}
          namePrefix="values"
        />
        <fieldset className="grid gap-2">
          <legend className="text-sm">Categories</legend>
          {data.cats.filter((category) => !category.contentTypeId || category.contentTypeId === data.type.id).map((category) => (
            <label key={category.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="categoryId" value={category.id} defaultChecked={data.selected.has(category.id)} />
              {category.name}
            </label>
          ))}
        </fieldset>
        {data.type.supportsSeo ? <SeoFields seo={data.seo} media={data.media.map((item) => ({ id: item.id, filename: item.filename }))} /> : null}
        <button className="admin-button justify-self-start" type="submit">Save entry</button>
      </form>
      {data.entry ? <form action={deleteEntry} className="mt-4"><input type="hidden" name="typeSlug" value={typeSlug} /><input type="hidden" name="entryId" value={data.entry.id} /><button className="admin-button danger" type="submit">Delete entry</button></form> : null}
    </>
  );
}
