import type { SeoShape } from "./seo";
import type { ThemeTokens } from "./theme";

export type MediaRef = {
  id: string;
  url: string;
  alt: string;
  caption: string;
  width: number | null;
  height: number | null;
};

export type PublicEntry = {
  id: string;
  title: string;
  slug: string;
  typeSlug: string;
  values: Record<string, unknown>;
  categorySlugs: string[];
  categoryNames: string[];
};

export type PublicSection = {
  id: string;
  key: string;
  config: Record<string, unknown>;
};

export type NavLink = {
  id: string;
  label: string;
  href: string;
  children: { id: string; label: string; href: string }[];
};

export type PublicSite = {
  id: string;
  name: string;
  slug: string;
  domain: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  theme: ThemeTokens;
  seo: SeoShape;
  header: NavLink[];
  footer: NavLink[];
  mobile: NavLink[];
  services: { title: string; href: string }[];
  contact: { email: string; phone: string };
  social: { label: string; href: string }[];
};

export type PublicPage = {
  id: string;
  title: string;
  slug: string;
  sections: PublicSection[];
  seo: SeoShape;
  entries: PublicEntry[];
  media: Record<string, MediaRef>;
};
