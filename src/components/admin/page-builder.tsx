"use client";

import { useEffect, useState } from "react";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { FormField } from "@/lib/fields";
import { addSection, deleteSection, reorderSections, updateSection } from "@/server/actions/manage";
import { DynamicFormFields } from "./dynamic-form";

type SectionRow = {
  id: string;
  key: string;
  name: string;
  isVisible: boolean;
  config: Record<string, unknown>;
  fields: FormField[];
};

export function PageBuilder({
  pageId,
  sections,
  catalog,
  media,
}: {
  pageId: string;
  sections: SectionRow[];
  catalog: { key: string; name: string }[];
  media: { id: string; filename: string }[];
}) {
  const [items, setItems] = useState(sections);
  const [ready, setReady] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  useEffect(() => setReady(true), []);

  async function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex((item) => item.id === active.id);
    const newIndex = items.findIndex((item) => item.id === over.id);
    const next = arrayMove(items, oldIndex, newIndex);
    setItems(next);
    await reorderSections(pageId, next.map((item) => item.id));
  }

  return (
    <div className="grid gap-4">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
          {items.map((section) => <SortableSection key={section.id} pageId={pageId} section={section} media={media} sortable={ready} />)}
        </SortableContext>
      </DndContext>
      <form action={addSection} className="admin-card flex flex-wrap items-end gap-3 p-4">
        <input type="hidden" name="pageId" value={pageId} />
        <label className="admin-label min-w-64">Add a section
          <select className="admin-select" name="sectionKey">
            {catalog.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}
          </select>
        </label>
        <button className="admin-button" type="submit">Add section</button>
      </form>
    </div>
  );
}

function SortableSection({ pageId, section, media, sortable: enabled }: { pageId: string; section: SectionRow; media: { id: string; filename: string }[]; sortable: boolean }) {
  const sortable = useSortable({ id: section.id, disabled: !enabled });
  const style = enabled ? { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition } : undefined;
  return (
    <article
      ref={enabled ? sortable.setNodeRef : undefined}
      style={style}
      className="admin-card p-4"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <button type="button" className="cursor-grab text-xs uppercase tracking-[0.16em] text-[#8a8175]" {...(enabled ? sortable.attributes : {})} {...(enabled ? sortable.listeners : {})}>Drag · {section.name}</button>
        <form action={deleteSection}>
          <input type="hidden" name="pageId" value={pageId} />
          <input type="hidden" name="sectionId" value={section.id} />
          <button className="admin-button danger" type="submit">Remove</button>
        </form>
      </div>
      <form action={updateSection} className="grid gap-4">
        <input type="hidden" name="pageId" value={pageId} />
        <input type="hidden" name="sectionId" value={section.id} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isVisible" defaultChecked={section.isVisible} /> Visible</label>
        <DynamicFormFields fields={section.fields} initial={section.config} media={media} namePrefix="f" />
        <button className="admin-button justify-self-start" type="submit">Save section</button>
      </form>
    </article>
  );
}
