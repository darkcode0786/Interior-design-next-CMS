import { isUuid } from "./safe-url";

export const FIELD_TYPES = [
  "text",
  "textarea",
  "richtext",
  "number",
  "decimal",
  "boolean",
  "date",
  "datetime",
  "email",
  "phone",
  "url",
  "image",
  "images",
  "file",
  "select",
  "multiselect",
  "checkbox",
  "radio",
  "relationship",
  "repeater",
  "group",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

export type FieldOption = { label: string; value: string };

export type FieldSettings = {
  options?: FieldOption[];
  multiple?: boolean;
  contentTypeSlug?: string;
  maxItems?: number;
};

export type FieldValidation = {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: "slug" | "alphanumeric";
  maxItems?: number;
};

export type FieldVisibility = { field: string; equals: string } | null;

export type FieldDefinition = {
  id?: string;
  key: string;
  label: string;
  fieldType: string;
  required?: boolean;
  description?: string;
  placeholder?: string;
  defaultValue?: unknown;
  validation?: FieldValidation | null;
  visibility?: FieldVisibility;
  settings?: FieldSettings | null;
  parentFieldId?: string | null;
  displayOrder?: number;
  searchable?: boolean;
};

export type FormField = {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  description?: string;
  placeholder?: string;
  options?: FieldOption[];
  fields?: FormField[];
  multiple?: boolean;
  visibility?: FieldVisibility;
  maxItems?: number;
};

const NAMED_PATTERNS = {
  slug: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  alphanumeric: /^[a-z0-9 ]+$/i,
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9+().\-\s]{7,20}$/;

export function isFieldType(value: string): value is FieldType {
  return (FIELD_TYPES as readonly string[]).includes(value);
}

export function toFormFields(fields: FieldDefinition[]): FormField[] {
  const roots = fields
    .filter((field) => !field.parentFieldId)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  return roots.map((field) => toFormField(field, fields));
}

function toFormField(field: FieldDefinition, all: FieldDefinition[]): FormField {
  const children = all
    .filter((child) => child.parentFieldId && child.parentFieldId === field.id)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
    .map((child) => toFormField(child, all));
  const multiple = field.fieldType === "images"
    || field.fieldType === "multiselect"
    || (field.fieldType === "checkbox" && (field.settings?.options?.length ?? 0) > 0)
    || (field.fieldType === "relationship" && field.settings?.multiple !== false);
  return {
    key: field.key,
    label: field.label,
    type: field.fieldType === "checkbox" && multiple ? "multiselect" : field.fieldType,
    required: field.required,
    description: field.description,
    placeholder: field.placeholder,
    options: field.settings?.options,
    fields: children,
    multiple,
    visibility: field.visibility,
    maxItems: field.settings?.maxItems ?? field.validation?.maxItems ?? 12,
  };
}

function visible(field: FormField, values: Record<string, unknown>) {
  if (!field.visibility?.field) return true;
  return String(values[field.visibility.field] ?? "") === String(field.visibility.equals ?? "");
}

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function validateValues(fields: FieldDefinition[], raw: Record<string, unknown>) {
  const tree = toFormFields(fields);
  const errors: string[] = [];
  const values: Record<string, unknown> = {};
  readNode(tree, raw, values, errors, "");
  const searchText = fields
    .filter((field) => field.searchable)
    .map((field) => flattenText(values[field.key]))
    .filter(Boolean)
    .join(" ");
  return { errors, values, searchText };
}

function readNode(
  fields: FormField[],
  raw: Record<string, unknown>,
  target: Record<string, unknown>,
  errors: string[],
  labelPrefix: string,
) {
  for (const field of fields) {
    const label = `${labelPrefix}${field.label}`;
    if (!visible(field, raw)) {
      target[field.key] = null;
      continue;
    }
    const value = coerce(field, raw[field.key], label, errors);
    target[field.key] = value;
  }
}

function coerce(field: FormField, value: unknown, label: string, errors: string[]): unknown {
  if (field.type === "group") {
    const source = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
    const nested: Record<string, unknown> = {};
    readNode(field.fields ?? [], source, nested, errors, `${label} / `);
    return nested;
  }
  if (field.type === "repeater") {
    const items = Array.isArray(value) ? value.slice(0, field.maxItems ?? 12) : [];
    return items.map((item, index) => {
      const source = item && typeof item === "object" ? item as Record<string, unknown> : {};
      const nested: Record<string, unknown> = {};
      readNode(field.fields ?? [], source, nested, errors, `${label} ${index + 1} / `);
      return nested;
    });
  }
  if (field.type === "boolean") {
    return value === true || value === "true" || value === "on" || value === "1";
  }
  if (field.type === "images" || field.type === "multiselect" || (field.type === "relationship" && field.multiple)) {
    const list = (Array.isArray(value) ? value : asText(value).split(","))
      .map((item) => String(item).trim())
      .filter(Boolean)
      .slice(0, field.maxItems ?? 24);
    if (field.required && list.length === 0) errors.push(`${label} is required.`);
    if ((field.type === "images" || field.type === "relationship") && list.some((item) => !isUuid(item))) {
      errors.push(`${label} has an invalid reference.`);
    }
    if (field.options?.length) {
      const allowed = new Set(field.options.map((option) => option.value));
      if (list.some((item) => !allowed.has(item))) errors.push(`${label} has an unknown option.`);
    }
    return list;
  }
  if (field.type === "number" || field.type === "decimal") {
    const text = asText(value);
    if (!text) {
      if (field.required) errors.push(`${label} is required.`);
      return null;
    }
    const parsed = Number(text);
    if (!Number.isFinite(parsed)) errors.push(`${label} must be a number.`);
    return field.type === "decimal" ? text : parsed;
  }
  const text = asText(value);
  if (!text) {
    if (field.required) errors.push(`${label} is required.`);
    return "";
  }
  if (text.length > 20000) errors.push(`${label} is too long.`);
  if (field.type === "email" && !EMAIL.test(text)) errors.push(`${label} must be an email.`);
  if (field.type === "phone" && !PHONE.test(text)) errors.push(`${label} must be a phone number.`);
  if ((field.type === "url") && !text.startsWith("/") && !/^https?:\/\//.test(text)) {
    errors.push(`${label} must be a URL.`);
  }
  if ((field.type === "image" || field.type === "file" || field.type === "relationship") && !isUuid(text)) {
    errors.push(`${label} has an invalid reference.`);
  }
  if ((field.type === "select" || field.type === "radio") && field.options?.length) {
    if (!field.options.some((option) => option.value === text)) errors.push(`${label} has an unknown option.`);
  }
  return text;
}

function flattenText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(flattenText).join(" ");
  if (value && typeof value === "object") return Object.values(value).map(flattenText).join(" ");
  return "";
}

export function readFormValues(form: FormData, fields: FormField[], prefix = "values") {
  return readPrefixed(form, fields, prefix);
}

function readPrefixed(form: FormData, fields: FormField[], prefix: string): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const field of fields) {
    const name = `${prefix}.${field.key}`;
    if (field.type === "group") {
      output[field.key] = readPrefixed(form, field.fields ?? [], name);
    } else if (field.type === "repeater") {
      const count = Math.min(Number(form.get(`${name}.__count`) ?? 0) || 0, field.maxItems ?? 12);
      output[field.key] = Array.from({ length: count }, (_, index) => readPrefixed(form, field.fields ?? [], `${name}.${index}`));
    } else if (field.type === "boolean") {
      output[field.key] = form.get(name) === "true" || form.get(name) === "on";
    } else if (field.multiple || field.type === "images" || field.type === "multiselect") {
      const many = form.getAll(name).map(String).filter(Boolean);
      output[field.key] = many.length ? many : asText(form.get(name)).split(",").filter(Boolean);
    } else {
      output[field.key] = String(form.get(name) ?? "");
    }
  }
  return output;
}

export function collectMediaIds(fields: FormField[], values: unknown, into: { id: string; fieldKey: string }[] = [], prefix = "") {
  if (!values || typeof values !== "object") return into;
  const record = values as Record<string, unknown>;
  for (const field of fields) {
    const key = prefix ? `${prefix}.${field.key}` : field.key;
    const value = record[field.key];
    if (field.type === "image" || field.type === "file") {
      if (typeof value === "string" && isUuid(value)) into.push({ id: value, fieldKey: key });
    } else if (field.type === "images" && Array.isArray(value)) {
      value.forEach((item) => {
        if (typeof item === "string" && isUuid(item)) into.push({ id: item, fieldKey: key });
      });
    } else if (field.type === "group") {
      collectMediaIds(field.fields ?? [], value, into, key);
    } else if (field.type === "repeater" && Array.isArray(value)) {
      value.forEach((item) => collectMediaIds(field.fields ?? [], item, into, key));
    }
  }
  return into;
}
