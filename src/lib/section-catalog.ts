import type { FormField } from "./fields";

export type SectionDefinition = {
  key: string;
  name: string;
  description: string;
  variants: string[];
  schema: { fields: FormField[] };
  defaultConfig: Record<string, unknown>;
};

const cta = (key: string, label: string): FormField => ({
  key,
  label,
  type: "group",
  fields: [
    { key: "label", label: "Label", type: "text" },
    { key: "href", label: "Link", type: "url" },
  ],
});

const themeVariant: FormField = {
  key: "themeVariant",
  label: "Theme variant",
  type: "select",
  options: [
    { label: "Light", value: "light" },
    { label: "Muted", value: "muted" },
    { label: "Dark", value: "dark" },
    { label: "Accent", value: "accent" },
  ],
};

function entrySection(key: string, name: string, description: string, layouts: string[], itemFields: FormField[]): SectionDefinition {
  return {
    key,
    name,
    description,
    variants: layouts,
    defaultConfig: { layout: layouts[0], limit: 6, themeVariant: "light" },
    schema: {
      fields: [
        { key: "kicker", label: "Kicker", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "intro", label: "Introduction", type: "textarea" },
        { key: "contentTypeSlug", label: "Content type slug", type: "text", description: "Leave empty to use the manual items below." },
        { key: "categorySlug", label: "Category slug", type: "text" },
        { key: "imageField", label: "Image field key", type: "text", placeholder: "image" },
        { key: "excerptField", label: "Excerpt field key", type: "text", placeholder: "summary" },
        { key: "limit", label: "Limit", type: "number" },
        { key: "layout", label: "Layout", type: "select", options: layouts.map((value) => ({ label: value, value })) },
        themeVariant,
        { key: "items", label: "Manual items", type: "repeater", maxItems: 12, fields: itemFields },
      ],
    },
  };
}

const cardFields: FormField[] = [
  { key: "title", label: "Title", type: "text" },
  { key: "text", label: "Text", type: "textarea" },
  { key: "image", label: "Image", type: "image" },
  { key: "href", label: "Link", type: "url" },
];

export const SECTION_CATALOG: SectionDefinition[] = [
  {
    key: "hero",
    name: "Hero",
    description: "Opening band with heading, media, and calls to action.",
    variants: ["overlay", "split", "centered"],
    defaultConfig: { layout: "overlay", alignment: "left", themeVariant: "dark" },
    schema: {
      fields: [
        { key: "subtitle", label: "Subtitle", type: "text" },
        { key: "heading", label: "Heading", type: "text", required: true },
        { key: "description", label: "Description", type: "textarea" },
        { key: "backgroundImage", label: "Background image", type: "image" },
        { key: "videoUrl", label: "Video URL", type: "url", description: "YouTube or Vimeo. The player is generated from the URL." },
        cta("primaryCta", "Primary CTA"),
        cta("secondaryCta", "Secondary CTA"),
        { key: "layout", label: "Layout", type: "select", options: ["overlay", "split", "centered"].map((value) => ({ label: value, value })) },
        { key: "alignment", label: "Alignment", type: "select", options: ["left", "center"].map((value) => ({ label: value, value })) },
        themeVariant,
      ],
    },
  },
  {
    key: "about",
    name: "About",
    description: "Studio or company introduction.",
    variants: ["split", "stacked"],
    defaultConfig: { layout: "split", themeVariant: "light" },
    schema: {
      fields: [
        { key: "kicker", label: "Kicker", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "body", label: "Body", type: "richtext" },
        { key: "image", label: "Image", type: "image" },
        { key: "layout", label: "Layout", type: "select", options: ["split", "stacked"].map((value) => ({ label: value, value })) },
        themeVariant,
      ],
    },
  },
  entrySection("services", "Services", "Service list from a content type or manual items.", ["numbered", "grid"], cardFields),
  entrySection("products", "Products", "Product or catalogue grid.", ["grid", "list"], cardFields),
  entrySection("projects", "Projects", "Editorial project grid.", ["editorial", "grid"], cardFields),
  entrySection("materials", "Materials", "Material or swatch grid.", ["swatch", "grid"], cardFields),
  entrySection("team", "Team", "People grid.", ["portraits", "list"], cardFields),
  entrySection("features", "Features", "Feature list.", ["split", "grid"], cardFields),
  {
    key: "gallery",
    name: "Gallery",
    description: "Image grid from the media library or a content type.",
    variants: ["grid", "masonry"],
    defaultConfig: { layout: "grid", limit: 8 },
    schema: {
      fields: [
        { key: "heading", label: "Heading", type: "text" },
        { key: "intro", label: "Introduction", type: "textarea" },
        { key: "images", label: "Images", type: "images" },
        { key: "contentTypeSlug", label: "Content type slug", type: "text" },
        { key: "imageField", label: "Image field key", type: "text" },
        { key: "limit", label: "Limit", type: "number" },
        { key: "layout", label: "Layout", type: "select", options: ["grid", "masonry"].map((value) => ({ label: value, value })) },
      ],
    },
  },
  {
    key: "testimonials",
    name: "Testimonials",
    description: "Quotes from a content type or manual items.",
    variants: ["quote", "grid"],
    defaultConfig: { layout: "quote", limit: 3, quoteField: "quote", roleField: "role", orgField: "organization" },
    schema: {
      fields: [
        { key: "kicker", label: "Kicker", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "contentTypeSlug", label: "Content type slug", type: "text" },
        { key: "quoteField", label: "Quote field key", type: "text" },
        { key: "roleField", label: "Role field key", type: "text" },
        { key: "orgField", label: "Organization field key", type: "text" },
        { key: "limit", label: "Limit", type: "number" },
        { key: "layout", label: "Layout", type: "select", options: ["quote", "grid"].map((value) => ({ label: value, value })) },
        {
          key: "items",
          label: "Manual quotes",
          type: "repeater",
          maxItems: 8,
          fields: [
            { key: "quote", label: "Quote", type: "textarea" },
            { key: "name", label: "Name", type: "text" },
            { key: "role", label: "Role", type: "text" },
          ],
        },
      ],
    },
  },
  {
    key: "statistics",
    name: "Statistics",
    description: "Large figures with labels.",
    variants: ["row"],
    defaultConfig: { layout: "row" },
    schema: {
      fields: [
        { key: "heading", label: "Heading", type: "text" },
        {
          key: "items",
          label: "Figures",
          type: "repeater",
          maxItems: 6,
          fields: [
            { key: "value", label: "Value", type: "text" },
            { key: "label", label: "Label", type: "text" },
          ],
        },
      ],
    },
  },
  {
    key: "process",
    name: "Process",
    description: "Ordered steps.",
    variants: ["steps"],
    defaultConfig: { layout: "steps" },
    schema: {
      fields: [
        { key: "kicker", label: "Kicker", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "intro", label: "Introduction", type: "textarea" },
        {
          key: "steps",
          label: "Steps",
          type: "repeater",
          maxItems: 8,
          fields: [
            { key: "title", label: "Title", type: "text" },
            { key: "description", label: "Description", type: "textarea" },
          ],
        },
      ],
    },
  },
  {
    key: "faq",
    name: "FAQ",
    description: "Questions and answers.",
    variants: ["list"],
    defaultConfig: { layout: "list" },
    schema: {
      fields: [
        { key: "heading", label: "Heading", type: "text" },
        { key: "intro", label: "Introduction", type: "textarea" },
        {
          key: "items",
          label: "Questions",
          type: "repeater",
          maxItems: 16,
          fields: [
            { key: "question", label: "Question", type: "text" },
            { key: "answer", label: "Answer", type: "textarea" },
          ],
        },
      ],
    },
  },
  {
    key: "contact",
    name: "Contact",
    description: "Enquiry form. The form fields are fixed; the copy is configurable.",
    variants: ["split", "stacked"],
    defaultConfig: { layout: "split", submitLabel: "Send", themeVariant: "light" },
    schema: {
      fields: [
        { key: "kicker", label: "Kicker", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "description", label: "Description", type: "textarea" },
        { key: "address", label: "Address", type: "textarea" },
        { key: "email", label: "Email", type: "email" },
        { key: "phone", label: "Phone", type: "phone" },
        { key: "submitLabel", label: "Button label", type: "text" },
        { key: "layout", label: "Layout", type: "select", options: ["split", "stacked"].map((value) => ({ label: value, value })) },
        themeVariant,
      ],
    },
  },
  {
    key: "cta",
    name: "CTA",
    description: "Closing call to action.",
    variants: ["band"],
    defaultConfig: { themeVariant: "dark" },
    schema: {
      fields: [
        { key: "heading", label: "Heading", type: "text" },
        { key: "description", label: "Description", type: "textarea" },
        cta("primaryCta", "Primary CTA"),
        cta("secondaryCta", "Secondary CTA"),
        themeVariant,
      ],
    },
  },
  {
    key: "text-image",
    name: "Text and Image",
    description: "Text beside an image.",
    variants: ["left", "right"],
    defaultConfig: { imagePosition: "right" },
    schema: {
      fields: [
        { key: "kicker", label: "Kicker", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "body", label: "Body", type: "richtext" },
        { key: "image", label: "Image", type: "image" },
        { key: "imagePosition", label: "Image position", type: "select", options: ["left", "right"].map((value) => ({ label: value, value })) },
      ],
    },
  },
  {
    key: "logo-cloud",
    name: "Logo Cloud",
    description: "A row of client or partner marks.",
    variants: ["row"],
    defaultConfig: {},
    schema: {
      fields: [
        { key: "heading", label: "Heading", type: "text" },
        {
          key: "logos",
          label: "Logos",
          type: "repeater",
          maxItems: 12,
          fields: [
            { key: "name", label: "Name", type: "text" },
            { key: "image", label: "Image", type: "image" },
          ],
        },
      ],
    },
  },
  {
    key: "video",
    name: "Video",
    description: "Allowlisted YouTube or Vimeo embed.",
    variants: ["frame"],
    defaultConfig: {},
    schema: {
      fields: [
        { key: "kicker", label: "Kicker", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "description", label: "Description", type: "textarea" },
        { key: "videoUrl", label: "Video URL", type: "url" },
        { key: "coverImage", label: "Cover image", type: "image" },
      ],
    },
  },
  {
    key: "custom",
    name: "Custom Content",
    description: "Structured heading, text, and image without a new component.",
    variants: ["prose", "band", "split"],
    defaultConfig: { layout: "prose", themeVariant: "light" },
    schema: {
      fields: [
        { key: "kicker", label: "Kicker", type: "text" },
        { key: "heading", label: "Heading", type: "text" },
        { key: "body", label: "Body", type: "richtext" },
        { key: "image", label: "Image", type: "image" },
        { key: "layout", label: "Layout", type: "select", options: ["prose", "band", "split"].map((value) => ({ label: value, value })) },
        themeVariant,
      ],
    },
  },
];

export function sectionByKey(key: string) {
  return SECTION_CATALOG.find((section) => section.key === key) ?? null;
}
