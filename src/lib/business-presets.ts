export type FieldBlueprint = {
  label: string;
  key: string;
  fieldType: string;
  required?: boolean;
  searchable?: boolean;
  placeholder?: string;
  settings?: Record<string, unknown>;
};

export type ContentBlueprint = {
  name: string;
  slug: string;
  description: string;
  icon: string;
  display: {
    publicListing: boolean;
    listLayout: string;
    detailLayout: string;
    imageField?: string;
    excerptField?: string;
  };
  fields: FieldBlueprint[];
};

export type SectionPreset = { key: string; config: Record<string, unknown> };

export type BusinessPreset = {
  name: string;
  slug: string;
  description: string;
  themeSlug: string;
  categories: string[];
  contentTypes: ContentBlueprint[];
  homepage: SectionPreset[];
};

const summary: FieldBlueprint = { label: "Summary", key: "summary", fieldType: "textarea", searchable: true };
const body: FieldBlueprint = { label: "Body", key: "body", fieldType: "richtext" };
const image: FieldBlueprint = { label: "Image", key: "image", fieldType: "image" };
const quote: FieldBlueprint = { label: "Quote", key: "quote", fieldType: "textarea", required: true, searchable: true };
const role: FieldBlueprint = { label: "Role", key: "role", fieldType: "text" };
const organization: FieldBlueprint = { label: "Organization", key: "organization", fieldType: "text" };

function type(
  name: string,
  slug: string,
  icon: string,
  fields: FieldBlueprint[],
  display: Partial<ContentBlueprint["display"]> = {},
): ContentBlueprint {
  return {
    name,
    slug,
    description: "",
    icon,
    display: {
      publicListing: true,
      listLayout: "grid",
      detailLayout: "article",
      excerptField: "summary",
      ...display,
    },
    fields,
  };
}

const services = type("Services", "services", "briefcase", [summary, body, image], { imageField: "image" });
const testimonials = type("Testimonials", "testimonials", "star", [quote, role, organization], {
  publicListing: false,
  excerptField: "quote",
});
const projects = type("Projects", "projects", "layout", [
  summary,
  { label: "Location", key: "location", fieldType: "text", searchable: true },
  { label: "Year", key: "year", fieldType: "text" },
  { label: "Cover", key: "cover", fieldType: "image" },
  { label: "Gallery", key: "gallery", fieldType: "images" },
  body,
], { listLayout: "editorial", imageField: "cover" });
const products = type("Products", "products", "box", [
  summary,
  image,
  { label: "SKU", key: "sku", fieldType: "text" },
  body,
], { imageField: "image" });
const materials = type("Materials", "materials", "layers", [
  summary,
  { label: "Finish", key: "finish", fieldType: "text" },
  image,
], { imageField: "image" });
const team = type("Team", "team", "users", [
  role,
  { label: "Bio", key: "bio", fieldType: "textarea" },
  { label: "Portrait", key: "portrait", fieldType: "image" },
], { imageField: "portrait", excerptField: "bio" });
const caseStudies = type("Case studies", "case-studies", "file", [
  summary,
  { label: "Client", key: "client", fieldType: "text" },
  { label: "Year", key: "year", fieldType: "text" },
  body,
  image,
], { listLayout: "editorial", imageField: "image" });

function home(partial: SectionPreset[]): SectionPreset[] {
  return partial;
}

export const BUSINESS_PRESETS: BusinessPreset[] = [
  {
    name: "Interior Design & Aluminium Works",
    slug: "interior-design-aluminium",
    description: "Rooms, furniture, and architectural metal planned as one practice.",
    themeSlug: "modura",
    categories: [
      "Wooden Panels",
      "PVC Panels",
      "Wallpaper",
      "Custom Furniture",
      "Aluminium Gates",
      "Aluminium Railings",
      "Aluminium Windows",
      "Aluminium Doors",
    ],
    contentTypes: [projects, services, materials, testimonials],
    homepage: home([
      {
        key: "hero",
        config: {
          subtitle: "Interior design & aluminium works",
          heading: "Material, proportion, and light.",
          description: "A single practice for wooden interiors and architectural aluminium — panels, furniture, gates, screens, and the rooms they belong to.",
          layout: "overlay",
          alignment: "left",
          themeVariant: "dark",
          primaryCta: { label: "View projects", href: "/projects" },
          secondaryCta: { label: "Start a brief", href: "/contact" },
        },
      },
      {
        key: "about",
        config: {
          kicker: "The practice",
          heading: "Timber and metal, composed together.",
          body: "Projects begin with the room, not the catalogue. Joinery, finishes, and aluminium sections are drawn as one set of proportions.\n\nThe workshop covers wooden panels, custom furniture, and the gates, railings, windows, and doors that close a facade.",
          layout: "split",
          themeVariant: "light",
        },
      },
      {
        key: "statistics",
        config: {
          items: [
            { value: "48", label: "Completed rooms and facades" },
            { value: "8", label: "Material families" },
            { value: "12", label: "Years in the workshop" },
          ],
        },
      },
      { key: "services", config: { kicker: "Scope", heading: "What the workshop takes on", contentTypeSlug: "services", excerptField: "summary", layout: "numbered", limit: 4 } },
      { key: "projects", config: { kicker: "Selected work", heading: "Recent compositions", contentTypeSlug: "projects", imageField: "cover", excerptField: "summary", layout: "editorial", limit: 4 } },
      { key: "materials", config: { kicker: "Library", heading: "Materials on the bench", contentTypeSlug: "materials", imageField: "image", excerptField: "summary", layout: "swatch", limit: 8 } },
      {
        key: "process",
        config: {
          kicker: "Method",
          heading: "From brief to installation",
          steps: [
            { title: "Consult", description: "Measure the room, the light, and the way the building is used." },
            { title: "Draw", description: "One set of drawings for joinery, finishes, and metal sections." },
            { title: "Make", description: "Fabricate timber and aluminium in the same schedule." },
            { title: "Install", description: "Site fitting, adjustment, and a quiet handover." },
          ],
        },
      },
      { key: "testimonials", config: { kicker: "Clients", heading: "Notes from completed work", contentTypeSlug: "testimonials", quoteField: "quote", roleField: "role", orgField: "organization", layout: "grid", limit: 3 } },
      {
        key: "cta",
        config: {
          heading: "Tell us about the room.",
          description: "Share a plan, a facade, or a piece of furniture that needs a material decision.",
          themeVariant: "dark",
          primaryCta: { label: "Contact the studio", href: "/contact" },
        },
      },
    ]),
  },
  {
    name: "Construction & Architecture",
    slug: "construction-architecture",
    description: "Buildings, sites, and the documents that hold them together.",
    themeSlug: "ledger",
    categories: ["Residential", "Commercial", "Landscape", "Interiors"],
    contentTypes: [projects, services, testimonials],
    homepage: home([
      { key: "hero", config: { subtitle: "Architecture", heading: "Buildings with a clear brief.", description: "Design, documentation, and site delivery for rooms and whole plots.", layout: "split", themeVariant: "light", primaryCta: { label: "See work", href: "/projects" } } },
      { key: "services", config: { heading: "Services", contentTypeSlug: "services", layout: "numbered", limit: 6 } },
      { key: "projects", config: { heading: "Projects", contentTypeSlug: "projects", imageField: "cover", layout: "editorial", limit: 6 } },
      { key: "contact", config: { heading: "Start a project", submitLabel: "Send", layout: "split" } },
    ]),
  },
  {
    name: "Furniture Manufacturing",
    slug: "furniture-manufacturing",
    description: "Pieces made to order, from prototype to batch.",
    themeSlug: "ledger",
    categories: ["Seating", "Tables", "Storage", "Outdoor"],
    contentTypes: [products, projects, testimonials],
    homepage: home([
      { key: "hero", config: { subtitle: "Manufacturing", heading: "Furniture made to a drawing.", layout: "centered", themeVariant: "muted", primaryCta: { label: "View pieces", href: "/products" } } },
      { key: "products", config: { heading: "Pieces", contentTypeSlug: "products", imageField: "image", layout: "grid", limit: 8 } },
      { key: "contact", config: { heading: "Request a making slot", submitLabel: "Send", layout: "stacked" } },
    ]),
  },
  {
    name: "Wooden Work",
    slug: "wooden-work",
    description: "Joinery, panels, and timber furniture.",
    themeSlug: "modura",
    categories: ["Panels", "Furniture", "Doors", "Flooring"],
    contentTypes: [products, projects, materials],
    homepage: home([
      { key: "hero", config: { subtitle: "Wood", heading: "Joinery with a measured hand.", layout: "overlay", themeVariant: "dark", primaryCta: { label: "See projects", href: "/projects" } } },
      { key: "products", config: { heading: "Work", contentTypeSlug: "products", layout: "grid", limit: 6 } },
      { key: "materials", config: { heading: "Timber", contentTypeSlug: "materials", layout: "swatch", limit: 6 } },
    ]),
  },
  {
    name: "Aluminium Fabrication",
    slug: "aluminium-fabrication",
    description: "Sections, gates, windows, and facade metal.",
    themeSlug: "ledger",
    categories: ["Gates", "Windows", "Doors", "Railings", "Facades"],
    contentTypes: [products, projects, materials],
    homepage: home([
      { key: "hero", config: { subtitle: "Fabrication", heading: "Aluminium, cut and finished to site.", layout: "split", themeVariant: "dark", primaryCta: { label: "View systems", href: "/products" } } },
      { key: "products", config: { heading: "Systems", contentTypeSlug: "products", layout: "grid", limit: 6 } },
      { key: "projects", config: { heading: "Installations", contentTypeSlug: "projects", imageField: "cover", layout: "editorial", limit: 4 } },
    ]),
  },
  {
    name: "Professional Services",
    slug: "professional-services",
    description: "Advisory work for operators and founders.",
    themeSlug: "ledger",
    categories: ["Advisory", "Workshops", "Retainers"],
    contentTypes: [services, caseStudies, team, testimonials],
    homepage: home([
      {
        key: "hero",
        config: {
          subtitle: "Counsel",
          heading: "A quieter kind of advice.",
          description: "Operating reviews, brand decisions, and founder conversations without the theatre.",
          layout: "split",
          alignment: "left",
          themeVariant: "light",
          primaryCta: { label: "See the work", href: "/case-studies" },
          secondaryCta: { label: "Write to us", href: "/contact" },
        },
      },
      { key: "services", config: { kicker: "Practice", heading: "How engagements run", contentTypeSlug: "services", layout: "numbered", limit: 4 } },
      { key: "features", config: { heading: "Where we are useful", layout: "split", items: [{ title: "Operating reviews", text: "A clear look at how the work actually moves." }, { title: "Decision memos", text: "Short written advice the team can reuse." }] } },
      { key: "team", config: { heading: "People", contentTypeSlug: "team", imageField: "portrait", excerptField: "bio", layout: "portraits", limit: 4 } },
      { key: "cta", config: { heading: "Bring a decision, not a deck.", themeVariant: "accent", primaryCta: { label: "Start a conversation", href: "/contact" } } },
    ]),
  },
  {
    name: "Beauty & Personal Care",
    slug: "beauty-personal-care",
    description: "Studios, treatments, and the people who provide them.",
    themeSlug: "ledger",
    categories: ["Skin", "Hair", "Treatments"],
    contentTypes: [services, team, testimonials],
    homepage: home([
      { key: "hero", config: { subtitle: "Studio", heading: "Care, scheduled with room to breathe.", layout: "centered", themeVariant: "muted", primaryCta: { label: "View services", href: "/services" } } },
      { key: "services", config: { heading: "Services", contentTypeSlug: "services", layout: "grid", limit: 6 } },
      { key: "team", config: { heading: "Practitioners", contentTypeSlug: "team", imageField: "portrait", layout: "portraits", limit: 4 } },
      { key: "contact", config: { heading: "Book a conversation", submitLabel: "Request a time", layout: "stacked" } },
    ]),
  },
  {
    name: "Manufacturing",
    slug: "manufacturing",
    description: "Production, materials, and the projects they ship into.",
    themeSlug: "ledger",
    categories: ["Components", "Assemblies", "Finishes"],
    contentTypes: [products, projects, materials],
    homepage: home([
      { key: "hero", config: { subtitle: "Production", heading: "Made to a specification.", layout: "split", themeVariant: "dark", primaryCta: { label: "Capabilities", href: "/products" } } },
      { key: "products", config: { heading: "Capabilities", contentTypeSlug: "products", layout: "grid", limit: 6 } },
      { key: "process", config: { heading: "How an order moves", steps: [{ title: "Specify", description: "Drawings, tolerances, and finish." }, { title: "Produce", description: "A dated slot on the floor." }, { title: "Deliver", description: "Packed, labelled, and traceable." }] } },
    ]),
  },
  {
    name: "General Services",
    slug: "general-services",
    description: "A neutral starting point for any service business.",
    themeSlug: "ledger",
    categories: ["Core", "Add-on"],
    contentTypes: [services, testimonials],
    homepage: home([
      { key: "hero", config: { subtitle: "Studio", heading: "Say what you do, plainly.", layout: "centered", themeVariant: "light", primaryCta: { label: "Our services", href: "/services" } } },
      { key: "services", config: { heading: "Services", contentTypeSlug: "services", layout: "numbered", limit: 6 } },
      { key: "contact", config: { heading: "Contact", submitLabel: "Send", layout: "split" } },
    ]),
  },
];
