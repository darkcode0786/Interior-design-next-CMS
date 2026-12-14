"use client";

import { useState } from "react";
import type { FormField } from "@/lib/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type MediaOption = { id: string; filename: string };
type Choice = { id: string; label: string };

export function DynamicFormFields({
  fields,
  initial,
  media,
  choices = {},
  namePrefix,
}: {
  fields: FormField[];
  initial: Record<string, unknown>;
  media: MediaOption[];
  choices?: Record<string, Choice[]>;
  namePrefix: string;
}) {
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  return <Fields fields={fields} values={values} onChange={setValues} media={media} choices={choices} namePrefix={namePrefix} />;
}

function Fields({
  fields,
  values,
  onChange,
  media,
  choices,
  namePrefix,
}: {
  fields: FormField[];
  values: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  media: MediaOption[];
  choices: Record<string, Choice[]>;
  namePrefix: string;
}) {
  function update(key: string, value: unknown) {
    onChange({ ...values, [key]: value });
  }
  return (
    <div className="grid gap-4">
      {fields.map((field) => {
        if (field.visibility && String(values[field.visibility.field] ?? "") !== String(field.visibility.equals ?? "")) return null;
        const name = `${namePrefix}.${field.key}`;
        const value = values[field.key];
        if (field.type === "group") {
          return (
            <fieldset key={field.key} className="grid gap-3 border border-[#e7e0d6] p-3">
              <legend className="px-1 text-sm">{field.label}</legend>
              <Fields
                fields={field.fields ?? []}
                values={(value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>}
                onChange={(next) => update(field.key, next)}
                media={media}
                choices={choices}
                namePrefix={name}
              />
            </fieldset>
          );
        }
        if (field.type === "repeater") {
          const items = Array.isArray(value) ? value as Record<string, unknown>[] : [];
          return (
            <div key={field.key} className="grid gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-[#5c564e]">{field.label}</span>
                <Button type="button" variant="secondary" size="sm" onClick={() => update(field.key, [...items, {}])}>Add</Button>
              </div>
              <input type="hidden" name={`${name}.__count`} value={items.length} />
              {items.map((item, index) => (
                <div key={index} className="border border-[#e7e0d6] p-3">
                  <Fields
                    fields={field.fields ?? []}
                    values={item}
                    onChange={(next) => update(field.key, items.map((row, rowIndex) => rowIndex === index ? next : row))}
                    media={media}
                    choices={choices}
                    namePrefix={`${name}.${index}`}
                  />
                  <Button type="button" variant="destructive" size="sm" className="mt-3" onClick={() => update(field.key, items.filter((_, rowIndex) => rowIndex !== index))}>Remove</Button>
                </div>
              ))}
            </div>
          );
        }
        return (
          <Label key={field.key}>
            {field.label}{field.required ? " *" : ""}
            {field.description ? <span className="text-xs">{field.description}</span> : null}
            <Control field={field} name={name} value={value} media={media} choices={choices[field.key] ?? []} onChange={(next) => update(field.key, next)} />
          </Label>
        );
      })}
    </div>
  );
}

function Control({
  field,
  name,
  value,
  media,
  choices,
  onChange,
}: {
  field: FormField;
  name: string;
  value: unknown;
  media: MediaOption[];
  choices: Choice[];
  onChange: (value: unknown) => void;
}) {
  if (field.type === "textarea" || field.type === "richtext") {
    return <Textarea className="min-h-28" name={name} value={String(value ?? "")} placeholder={field.placeholder} onChange={(event) => onChange(event.target.value)} />;
  }
  if (field.type === "boolean") {
    return <input type="checkbox" name={name} value="true" checked={value === true || value === "true"} onChange={(event) => onChange(event.target.checked)} />;
  }
  if (field.type === "select" || field.type === "radio") {
    return (
      <select className="admin-select" name={name} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)}>
        <option value="">Select</option>
        {(field.options ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    );
  }
  if (field.type === "multiselect") {
    const selected = Array.isArray(value) ? value.map(String) : [];
    return (
      <div className="grid gap-1">
        {(field.options ?? []).map((option) => (
          <label key={option.value} className="flex items-center gap-2 text-sm text-[#1c1917]">
            <input
              type="checkbox"
              name={name}
              value={option.value}
              checked={selected.includes(option.value)}
              onChange={(event) => onChange(event.target.checked ? [...selected, option.value] : selected.filter((item) => item !== option.value))}
            />
            {option.label}
          </label>
        ))}
      </div>
    );
  }
  if (field.type === "image" || field.type === "file") {
    return (
      <select className="admin-select" name={name} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)}>
        <option value="">None</option>
        {media.map((item) => <option key={item.id} value={item.id}>{item.filename}</option>)}
      </select>
    );
  }
  if (field.type === "images") {
    const selected = Array.isArray(value) ? value.map(String) : [];
    return (
      <div className="grid gap-1">
        {selected.map((id) => <input key={id} type="hidden" name={name} value={id} />)}
        {media.map((item) => (
          <label key={item.id} className="flex items-center gap-2 text-sm text-[#1c1917]">
            <input
              type="checkbox"
              checked={selected.includes(item.id)}
              onChange={(event) => onChange(event.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))}
            />
            {item.filename}
          </label>
        ))}
      </div>
    );
  }
  if (field.type === "relationship") {
    const multiple = field.multiple !== false;
    const selected = Array.isArray(value) ? value.map(String) : value ? [String(value)] : [];
    if (!multiple) {
      return (
        <select className="admin-select" name={name} value={selected[0] ?? ""} onChange={(event) => onChange(event.target.value)}>
          <option value="">None</option>
          {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
        </select>
      );
    }
    return (
      <div className="grid gap-1">
        {choices.map((choice) => (
          <label key={choice.id} className="flex items-center gap-2 text-sm text-[#1c1917]">
            <input
              type="checkbox"
              name={name}
              value={choice.id}
              checked={selected.includes(choice.id)}
              onChange={(event) => onChange(event.target.checked ? [...selected, choice.id] : selected.filter((id) => id !== choice.id))}
            />
            {choice.label}
          </label>
        ))}
      </div>
    );
  }
  const inputType = field.type === "number" || field.type === "decimal" ? "number" : field.type === "date" ? "date" : field.type === "datetime" ? "datetime-local" : field.type === "email" ? "email" : field.type === "url" ? "url" : "text";
  return <Input type={inputType} name={name} value={String(value ?? "")} placeholder={field.placeholder} step={field.type === "decimal" ? "0.01" : undefined} onChange={(event) => onChange(event.target.value)} />;
}

export function SeoFields({
  seo,
  media,
}: {
  seo?: {
    title?: string;
    description?: string;
    focusKeyword?: string;
    canonicalUrl?: string;
    ogTitle?: string;
    ogDescription?: string;
    ogImageId?: string | null;
    twitterTitle?: string;
    twitterDescription?: string;
    keywords?: string;
    author?: string;
    locale?: string;
    robotsIndex?: boolean;
    robotsFollow?: boolean;
    structuredData?: unknown;
  } | null;
  media: MediaOption[];
}) {
  return (
    <fieldset className="grid gap-3 border border-[#e7e0d6] p-4">
      <legend className="px-1 text-sm">SEO</legend>
      <label className="admin-label">Title<input className="admin-input" name="seo_title" defaultValue={seo?.title ?? ""} /></label>
      <label className="admin-label">Meta description<textarea className="admin-textarea" name="seo_description" defaultValue={seo?.description ?? ""} /></label>
      <label className="admin-label">Focus keyword<input className="admin-input" name="seo_focus" defaultValue={seo?.focusKeyword ?? ""} /></label>
      <label className="admin-label">Keywords<input className="admin-input" name="seo_keywords" defaultValue={seo?.keywords ?? ""} placeholder="interior design Noida, aluminium work" /></label>
      <label className="admin-label">Author<input className="admin-input" name="seo_author" defaultValue={seo?.author ?? ""} /></label>
      <label className="admin-label">Locale<input className="admin-input" name="seo_locale" defaultValue={seo?.locale || "en_IN"} /></label>
      <label className="admin-label">Canonical URL<input className="admin-input" name="seo_canonical" defaultValue={seo?.canonicalUrl ?? ""} /></label>
      <label className="admin-label">OG title<input className="admin-input" name="seo_og_title" defaultValue={seo?.ogTitle ?? ""} /></label>
      <label className="admin-label">OG description<textarea className="admin-textarea" name="seo_og_description" defaultValue={seo?.ogDescription ?? ""} /></label>
      <label className="admin-label">OG / Twitter image
        <select className="admin-select" name="seo_og_image" defaultValue={seo?.ogImageId ?? ""}>
          <option value="">None</option>
          {media.map((item) => <option key={item.id} value={item.id}>{item.filename}</option>)}
        </select>
      </label>
      <label className="admin-label">Twitter title<input className="admin-input" name="seo_twitter_title" defaultValue={seo?.twitterTitle ?? ""} /></label>
      <label className="admin-label">Twitter description<textarea className="admin-textarea" name="seo_twitter_description" defaultValue={seo?.twitterDescription ?? ""} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="seo_index" defaultChecked={seo?.robotsIndex !== false} /> Index</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="seo_follow" defaultChecked={seo?.robotsFollow !== false} /> Follow</label>
      <label className="admin-label">Structured data JSON
        <textarea className="admin-textarea min-h-28 font-mono text-xs" name="seo_structured" defaultValue={seo?.structuredData ? JSON.stringify(seo.structuredData, null, 2) : ""} />
      </label>
    </fieldset>
  );
}
