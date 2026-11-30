import type { ReactNode } from "react";
import { renderMarkdown } from "@/lib/markdown";
import { safeHref, safeVideoEmbed } from "@/lib/safe-url";
import type { MediaRef, PublicEntry, PublicSection } from "@/lib/public-types";
import { submitEnquiry } from "@/server/actions/enquiries";
import { Icon } from "@/components/site/icons";
import { TestimonialCarousel } from "@/components/site/testimonial-carousel";
import { CardCarousel } from "@/components/site/card-carousel";
import { HeroCarousel } from "@/components/site/hero-carousel";

type Card = { title: string; text: string; image?: string; alt: string; href: string };
type Quote = { quote: string; name: string; role: string };

function text(config: Record<string, unknown>, key: string) {
  const value = config[key];
  return typeof value === "string" ? value.trim() : "";
}

function mediaUrl(media: Record<string, MediaRef>, id: unknown) {
  return typeof id === "string" ? media[id] : undefined;
}

function limitOf(config: Record<string, unknown>, fallback = 6) {
  const value = Number(config.limit);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(value, 24);
}

function cardsFor(config: Record<string, unknown>, entries: PublicEntry[], media: Record<string, MediaRef>): Card[] {
  const typeSlug = text(config, "contentTypeSlug");
  const imageField = text(config, "imageField") || "image";
  const excerptField = text(config, "excerptField") || "summary";
  const category = text(config, "categorySlug");
  const limit = limitOf(config);
  const matched = typeSlug
    ? entries.filter((entry) => entry.typeSlug === typeSlug && (!category || entry.categorySlugs.includes(category)))
    : [];
  if (matched.length) {
    return matched.slice(0, limit).map((entry) => {
      const image = mediaUrl(media, entry.values[imageField] ?? entry.values.image ?? entry.values.cover);
      return {
        title: entry.title,
        text: String(entry.values[excerptField] ?? ""),
        image: image?.url,
        alt: image?.alt || entry.title,
        href: `/${entry.typeSlug}/${entry.slug}`,
      };
    });
  }
  const manual = Array.isArray(config.items) ? config.items : [];
  return manual.slice(0, limit).map((item) => {
    const record = item && typeof item === "object" ? item as Record<string, unknown> : {};
    const image = mediaUrl(media, record.image);
    return {
      title: String(record.title ?? ""),
      text: String(record.text ?? ""),
      image: image?.url,
      alt: image?.alt || String(record.title ?? ""),
      href: safeHref(record.href),
    };
  }).filter((item) => item.title);
}

function quotesFor(config: Record<string, unknown>, entries: PublicEntry[]): Quote[] {
  const typeSlug = text(config, "contentTypeSlug");
  const quoteField = text(config, "quoteField") || "quote";
  const roleField = text(config, "roleField") || "role";
  const orgField = text(config, "orgField") || "organization";
  const matched = typeSlug ? entries.filter((entry) => entry.typeSlug === typeSlug) : [];
  if (matched.length) {
    return matched.slice(0, limitOf(config, 3)).map((entry) => ({
      quote: String(entry.values[quoteField] ?? ""),
      name: entry.title,
      role: [entry.values[roleField], entry.values[orgField]].filter(Boolean).join(", "),
    })).filter((item) => item.quote);
  }
  const manual = Array.isArray(config.items) ? config.items : [];
  return manual.slice(0, 8).map((item) => {
    const record = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return { quote: String(record.quote ?? ""), name: String(record.name ?? ""), role: String(record.role ?? "") };
  }).filter((item) => item.quote);
}

function band(config: Record<string, unknown>) {
  const variant = text(config, "themeVariant");
  if (variant === "dark") return "band-dark";
  if (variant === "muted") return "band-muted";
  if (variant === "accent") return "band-accent";
  return "";
}

function Ctas({ config }: { config: Record<string, unknown> }) {
  const primary = config.primaryCta as { label?: string; href?: string } | undefined;
  const secondary = config.secondaryCta as { label?: string; href?: string } | undefined;
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      {primary?.label && safeHref(primary.href) ? <a className="btn" href={safeHref(primary.href)}>{primary.label}</a> : null}
      {secondary?.label && safeHref(secondary.href) ? <a className="btn-secondary" href={safeHref(secondary.href)}>{secondary.label}</a> : null}
    </div>
  );
}

function Rich({ value }: { value: string }) {
  const html = renderMarkdown(value);
  if (!html) return null;
  return <div className="prose max-w-2xl" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function HeroSection({ config, media }: { config: Record<string, unknown>; media: Record<string, MediaRef> }) {
  const images = [
    mediaUrl(media, config.backgroundImage),
    ...(Array.isArray(config.slides) ? config.slides.map((id) => mediaUrl(media, id)) : []),
  ].filter((item): item is MediaRef => Boolean(item));
  const unique = images.filter((item, index) => images.findIndex((other) => other.url === item.url) === index);
  const align = text(config, "alignment") === "center" ? "text-center items-center" : "text-left items-start";
  const copy = (
    <div className={`flex max-w-3xl flex-col ${align}`}>
      {text(config, "subtitle") ? <p className="kicker">{text(config, "subtitle")}</p> : null}
      <h1 className="display mt-4">{text(config, "heading") || "Add a heading"}</h1>
      {text(config, "description") ? <p className="mt-6 max-w-xl text-base opacity-80">{text(config, "description")}</p> : null}
      <Ctas config={config} />
    </div>
  );
  if ((text(config, "layout") || "overlay") === "split") {
    const image = unique[0];
    return (
      <section className={`section ${band(config)}`}>
        <div className="site-container grid items-center gap-10 md:grid-cols-2">
          {copy}
          <figure className="min-h-80 overflow-hidden bg-[var(--color-secondary)]">
            {image ? <img src={image.url} alt={image.alt} className="h-full w-full object-cover" /> : <div className="h-80" />}
          </figure>
        </div>
      </section>
    );
  }
  return <HeroCarousel slides={unique.map((item) => ({ url: item.url, alt: item.alt }))}>{copy}</HeroCarousel>;
}

export function AboutSection({ config, media }: { config: Record<string, unknown>; media: Record<string, MediaRef> }) {
  const image = mediaUrl(media, config.image);
  const stacked = text(config, "layout") === "stacked";
  return (
    <section className={`section ${band(config)}`}>
      <div className={`site-container grid gap-10 ${stacked ? "" : "md:grid-cols-[1.1fr_.9fr] md:items-center"}`}>
        <div>
          {text(config, "kicker") ? <p className="kicker">{text(config, "kicker")}</p> : null}
          <h2 className="h1 mt-4">{text(config, "heading")}</h2>
          <div className="mt-6"><Rich value={text(config, "body")} /></div>
        </div>
        {image ? <img src={image.url} alt={image.alt} className="aspect-[4/5] w-full object-cover" /> : null}
      </div>
    </section>
  );
}

function EntrySection({ config, entries, media, presentation }: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef>; presentation: string }) {
  const items = cardsFor(config, entries, media);
  if (!items.length && !text(config, "heading")) return null;
  const layout = text(config, "layout") || presentation;
  return (
    <section className={`section ${band(config)}`}>
      <div className="site-container">
        {text(config, "kicker") ? <p className="kicker">{text(config, "kicker")}</p> : null}
        {text(config, "heading") ? <h2 className="h1 mt-3 max-w-3xl">{text(config, "heading")}</h2> : null}
        {text(config, "intro") ? <p className="mt-4 max-w-2xl opacity-75">{text(config, "intro")}</p> : null}
        {(layout === "numbered" || (presentation === "services" && !["grid", "editorial", "list", "split", "swatch", "portraits"].includes(layout))) ? (
          <ol className="mt-12">
            {items.map((item, index) => (
              <li key={`${item.title}-${index}`} className="grid gap-4 border-t border-current/15 py-8 md:grid-cols-12">
                <span className="kicker md:col-span-2">{String(index + 1).padStart(2, "0")}</span>
                <a href={item.href || undefined} className="md:col-span-4"><h3 className="h3">{item.title}</h3></a>
                <p className="md:col-span-6 opacity-75">{item.text}</p>
              </li>
            ))}
          </ol>
        ) : null}
        {layout === "editorial" ? (
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {items.map((item, index) => (
              <a key={`${item.title}-${index}`} href={item.href || undefined} className={index === 0 ? "md:col-span-2" : ""}>
                <div className={`zoom-frame overflow-hidden bg-[var(--color-secondary)] ${index === 0 ? "aspect-[16/8]" : "aspect-[4/5]"}`}>
                  {item.image ? <img src={item.image} alt={item.alt} className="h-full w-full object-cover" /> : null}
                </div>
                <h3 className="h3 mt-4">{item.title}</h3>
                <p className="mt-2 max-w-xl opacity-70">{item.text}</p>
              </a>
            ))}
          </div>
        ) : null}
        {(layout === "grid" || layout === "swatch" || layout === "portraits" || (presentation === "services" && layout === "grid")) ? (
          <div className={`mt-12 grid gap-5 ${layout === "swatch" ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
            {items.map((item, index) => (
              <a key={`${item.title}-${index}`} href={item.href || undefined} className="block">
                <div className={`zoom-frame overflow-hidden bg-[var(--color-secondary)] ${layout === "portraits" ? "aspect-[3/4]" : "aspect-[4/5]"}`}>
                  {item.image ? <img src={item.image} alt={item.alt} className="h-full w-full object-cover" /> : null}
                </div>
                <h3 className="mt-4 font-heading text-2xl">{item.title}</h3>
                {item.text ? <p className="mt-2 text-sm opacity-70">{item.text}</p> : null}
              </a>
            ))}
          </div>
        ) : null}
        {layout === "carousel" ? <CardCarousel items={items} /> : null}
        {layout === "list" || layout === "split" ? (
          <div className="mt-10 grid gap-8 md:grid-cols-2">
            {items.map((item, index) => (
              <article key={`${item.title}-${index}`} className="border-t border-current/15 pt-5">
                <h3 className="font-heading text-3xl">{item.title}</h3>
                <p className="mt-3 opacity-75">{item.text}</p>
              </article>
            ))}
          </div>
        ) : null}
        {text(config, "contentTypeSlug") ? (
          <a className="btn mt-10" href={`/${text(config, "contentTypeSlug")}`}>View more</a>
        ) : null}
      </div>
    </section>
  );
}

export function ServicesSection(props: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef> }) {
  return <EntrySection {...props} presentation="services" />;
}
export function ProductsSection(props: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef> }) {
  return <EntrySection {...props} presentation="products" />;
}
export function ProjectsSection(props: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef> }) {
  return <EntrySection {...props} presentation="projects" />;
}
export function MaterialsSection(props: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef> }) {
  return <EntrySection {...props} presentation="materials" />;
}
export function TeamSection(props: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef> }) {
  return <EntrySection {...props} presentation="team" />;
}
export function FeaturesSection(props: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef> }) {
  return <EntrySection {...props} presentation="features" />;
}

export function GallerySection({ config, entries, media }: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef> }) {
  const direct = Array.isArray(config.images) ? config.images.map((id) => mediaUrl(media, id)).filter((item): item is MediaRef => Boolean(item)) : [];
  const fromEntries = cardsFor(config, entries, media).map((card) => card.image ? { url: card.image, alt: card.alt } : null).filter((item): item is { url: string; alt: string } => Boolean(item));
  const images = direct.length ? direct.map((item) => ({ url: item.url, alt: item.alt })) : fromEntries;
  if (!images.length) return null;
  return (
    <section className="section">
      <div className="site-container">
        {text(config, "heading") ? <h2 className="h1">{text(config, "heading")}</h2> : null}
        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3">
          {images.map((image, index) => <img key={image.url + index} src={image.url} alt={image.alt} className="aspect-square w-full object-cover" />)}
        </div>
      </div>
    </section>
  );
}

export function TestimonialsSection({ config, entries, media }: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef> }) {
  const quotes = quotesFor(config, entries);
  if (!quotes.length) return null;
  const photos = entries
    .filter((entry) => entry.typeSlug === "projects")
    .map((entry) => mediaUrl(media, entry.values.cover ?? entry.values.image))
    .filter((item): item is MediaRef => Boolean(item));
  return (
    <section className="section">
      <div className="site-container">
        {text(config, "kicker") ? <p className="kicker">{text(config, "kicker")}</p> : null}
        {text(config, "heading") ? <h2 className="h2 mt-3">{text(config, "heading")}</h2> : null}
        <TestimonialCarousel
          slides={quotes.map((quote, index) => {
            const photo = photos[index % Math.max(photos.length, 1)];
            return { quote: quote.quote, name: quote.name, role: quote.role, image: photo?.url };
          })}
        />
      </div>
    </section>
  );
}

export function StatisticsSection({ config }: { config: Record<string, unknown> }) {
  const items = Array.isArray(config.items) ? config.items : [];
  if (!items.length) return null;
  return (
    <section className="section">
      <div className="site-container grid gap-8 border-y border-current/15 py-10 sm:grid-cols-3">
        {items.map((item, index) => {
          const record = item && typeof item === "object" ? item as Record<string, unknown> : {};
          return (
            <div key={index}>
              <p className="font-heading text-5xl">{String(record.value ?? "")}</p>
              <p className="mt-2 text-sm opacity-70">{String(record.label ?? "")}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const STEP_ICONS = ["home", "pencil", "layers", "check"];
const BENTO = [
  "md:col-span-2 md:row-span-2 text-[var(--color-background)]",
  "md:col-span-2 text-white",
  "",
  "",
];
const WASH = [
  "bg-[color-mix(in_srgb,var(--color-primary)_58%,transparent)]",
  "bg-[color-mix(in_srgb,var(--color-accent)_52%,transparent)]",
  "bg-[color-mix(in_srgb,#f4efe6_72%,transparent)]",
  "bg-[color-mix(in_srgb,#e7d7c3_68%,transparent)]",
];

export function ProcessSection({ config, entries = [], media = {} }: { config: Record<string, unknown>; entries?: PublicEntry[]; media?: Record<string, MediaRef> }) {
  const steps = Array.isArray(config.steps) ? config.steps : [];
  const photos = entries
    .filter((entry) => entry.typeSlug === "projects")
    .map((entry) => mediaUrl(media, entry.values.cover ?? entry.values.image))
    .filter((item): item is MediaRef => Boolean(item));
  return (
    <section className="section">
      <div className="site-container">
        {text(config, "kicker") ? <p className="kicker">{text(config, "kicker")}</p> : null}
        <h2 className="h1 mt-3">{text(config, "heading")}</h2>
        {text(config, "intro") ? <p className="mt-4 max-w-2xl opacity-75">{text(config, "intro")}</p> : null}
        <ol className="mt-10 grid gap-3 md:grid-cols-4 md:grid-rows-2">
          {steps.map((step, index) => {
            const record = step && typeof step === "object" ? step as Record<string, unknown> : {};
            const photo = photos[index % Math.max(photos.length, 1)];
            return (
              <li key={index} className={`relative flex min-h-52 flex-col justify-between overflow-hidden p-6 ${BENTO[index % BENTO.length]}`}>
                {photo ? <img src={photo.url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
                <div className={`absolute inset-0 ${WASH[index % WASH.length]}`} />
                <span className="process-icon relative z-10"><Icon name={STEP_ICONS[index % STEP_ICONS.length]} /></span>
                <div className="relative z-10">
                  <h3 className="font-heading text-3xl">{String(record.title ?? "")}</h3>
                  <p className="mt-3 text-sm opacity-90">{String(record.description ?? "")}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

export function FaqSection({ config }: { config: Record<string, unknown> }) {
  const items = Array.isArray(config.items) ? config.items : [];
  return (
    <section className="section">
      <div className="site-container grid gap-8 md:grid-cols-[.7fr_1.3fr]">
        <h2 className="h2">{text(config, "heading") || "Questions"}</h2>
        <div>
          {items.map((item, index) => {
            const record = item && typeof item === "object" ? item as Record<string, unknown> : {};
            return (
              <details key={index} className="border-t border-current/15 py-4">
                <summary className="cursor-pointer font-heading text-2xl">{String(record.question ?? "")}</summary>
                <p className="mt-3 max-w-xl opacity-75">{String(record.answer ?? "")}</p>
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function ContactSection({ config, returnTo }: { config: Record<string, unknown>; returnTo: string }) {
  return (
    <section className={`section ${band(config)}`}>
      <div className={`site-container grid gap-10 ${text(config, "layout") === "stacked" ? "" : "md:grid-cols-2"}`}>
        <div>
          {text(config, "kicker") ? <p className="kicker">{text(config, "kicker")}</p> : null}
          <h2 className="h1 mt-3">{text(config, "heading") || "Contact"}</h2>
          {text(config, "description") ? <p className="mt-4 max-w-md opacity-75">{text(config, "description")}</p> : null}
          <div className="mt-8 space-y-2 text-sm">
            {text(config, "email") ? <p>{text(config, "email")}</p> : null}
            {text(config, "phone") ? <p>{text(config, "phone")}</p> : null}
            {text(config, "address") ? <p className="whitespace-pre-line opacity-75">{text(config, "address")}</p> : null}
          </div>
        </div>
        <form action={submitEnquiry} className="grid gap-3">
          <input type="hidden" name="return_to" value={returnTo} />
          <input className="field" name="name" required placeholder="Name" aria-label="Name" />
          <input className="field" type="email" name="email" required placeholder="Email" aria-label="Email" />
          <input className="field" name="phone" placeholder="Phone" aria-label="Phone" />
          <textarea className="field min-h-36" name="message" required placeholder="Message" aria-label="Message" />
          <input className="hidden" tabIndex={-1} autoComplete="off" name="company_website" aria-hidden="true" />
          <button className="btn justify-self-start" type="submit">{text(config, "submitLabel") || "Send"}</button>
        </form>
      </div>
    </section>
  );
}

export function CtaSection({ config, media }: { config: Record<string, unknown>; media: Record<string, MediaRef> }) {
  const image = mediaUrl(media, config.backgroundImage);
  const copy = text(config, "description") || text(config, "text");
  return (
    <section className={`relative section overflow-hidden ${image ? "band-dark" : band(config) || "band-dark"}`}>
      {image ? <img src={image.url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
      {image ? <div className="absolute inset-0 bg-black/55" /> : null}
      <div className={`site-container relative z-10 ${image ? "text-white" : ""}`}>
        <h2 className="h1 max-w-3xl">{text(config, "heading")}</h2>
        {copy ? <p className="mt-4 max-w-xl opacity-90">{copy}</p> : null}
        <Ctas config={config} />
      </div>
    </section>
  );
}

export function TextImageSection({ config, media }: { config: Record<string, unknown>; media: Record<string, MediaRef> }) {
  const image = mediaUrl(media, config.image);
  const reversed = text(config, "imagePosition") === "left";
  return (
    <section className="section">
      <div className="site-container grid items-center gap-10 md:grid-cols-2">
        <div className={reversed ? "md:order-2" : ""}>
          {text(config, "kicker") ? <p className="kicker">{text(config, "kicker")}</p> : null}
          <h2 className="h2 mt-3">{text(config, "heading")}</h2>
          <div className="mt-5"><Rich value={text(config, "body")} /></div>
        </div>
        {image ? <img src={image.url} alt={image.alt} className={`aspect-[5/4] w-full object-cover ${reversed ? "md:order-1" : ""}`} /> : null}
      </div>
    </section>
  );
}

export function LogoCloudSection({ config, media }: { config: Record<string, unknown>; media: Record<string, MediaRef> }) {
  const logos = Array.isArray(config.logos) ? config.logos : [];
  if (!logos.length) return null;
  return (
    <section className="section">
      <div className="site-container">
        {text(config, "heading") ? <p className="kicker">{text(config, "heading")}</p> : null}
        <ul className="mt-6 flex flex-wrap gap-3">
          {logos.map((logo, index) => {
            const record = logo && typeof logo === "object" ? logo as Record<string, unknown> : {};
            const image = mediaUrl(media, record.image);
            return <li key={index} className="border border-current/15 px-4 py-3 text-sm">{image ? <img src={image.url} alt={image.alt || String(record.name ?? "")} className="h-8" /> : String(record.name ?? "")}</li>;
          })}
        </ul>
      </div>
    </section>
  );
}

export function VideoSection({ config, media }: { config: Record<string, unknown>; media: Record<string, MediaRef> }) {
  const embed = safeVideoEmbed(config.videoUrl);
  const cover = mediaUrl(media, config.coverImage);
  return (
    <section className="section">
      <div className="site-container">
        {text(config, "kicker") ? <p className="kicker">{text(config, "kicker")}</p> : null}
        {text(config, "heading") ? <h2 className="h2 mt-3">{text(config, "heading")}</h2> : null}
        {text(config, "description") ? <p className="mt-4 max-w-2xl opacity-75">{text(config, "description")}</p> : null}
        <div className="mt-8 aspect-video overflow-hidden bg-black">
          {embed ? <iframe className="h-full w-full" src={embed} title={text(config, "heading") || "Video"} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /> : cover ? <img src={cover.url} alt={cover.alt} className="h-full w-full object-cover" /> : null}
        </div>
      </div>
    </section>
  );
}

export function CustomSection({ config, media }: { config: Record<string, unknown>; media: Record<string, MediaRef> }) {
  const image = mediaUrl(media, config.image);
  const layout = text(config, "layout");
  return (
    <section className={`section ${band(config)}`}>
      <div className={`site-container ${layout === "split" ? "grid items-center gap-8 md:grid-cols-2" : "max-w-3xl"}`}>
        <div>
          {text(config, "kicker") ? <p className="kicker">{text(config, "kicker")}</p> : null}
          {text(config, "heading") ? <h2 className="h2 mt-3">{text(config, "heading")}</h2> : null}
          <div className="mt-5"><Rich value={text(config, "body")} /></div>
        </div>
        {image ? <img src={image.url} alt={image.alt} className="mt-6 w-full object-cover" /> : null}
      </div>
    </section>
  );
}

const registry: Record<string, (props: { config: Record<string, unknown>; entries: PublicEntry[]; media: Record<string, MediaRef>; preview?: boolean; returnTo: string }) => ReactNode> = {
  hero: HeroSection,
  about: AboutSection,
  services: ServicesSection,
  products: ProductsSection,
  projects: ProjectsSection,
  materials: MaterialsSection,
  team: TeamSection,
  features: FeaturesSection,
  gallery: GallerySection,
  testimonials: TestimonialsSection,
  statistics: StatisticsSection,
  process: ProcessSection,
  faq: FaqSection,
  contact: ContactSection,
  cta: CtaSection,
  "text-image": TextImageSection,
  "logo-cloud": LogoCloudSection,
  video: VideoSection,
  custom: CustomSection,
};

export function HomeBlocks({
  shared,
  skip = [],
}: {
  shared: { sections: { key: string; config: Record<string, unknown> }[]; entries: PublicEntry[]; media: Record<string, MediaRef> } | null;
  skip?: string[];
}) {
  if (!shared) return null;
  const hidden = new Set(skip);
  return (
    <>
      {shared.sections.filter((section) => !hidden.has(section.key)).map((section) => {
        const Component = registry[section.key];
        if (!Component) return null;
        return <Component key={section.key} config={section.config} entries={shared.entries} media={shared.media} returnTo="/" />;
      })}
    </>
  );
}

export function RenderSections({
  sections,
  entries,
  media,
  preview = false,
  returnTo = "/",
}: {
  sections: PublicSection[];
  entries: PublicEntry[];
  media: Record<string, MediaRef>;
  preview?: boolean;
  returnTo?: string;
}) {
  return (
    <>
      {sections.map((section) => {
        const Component = registry[section.key];
        if (!Component) {
          if (!preview) return null;
          return <section key={section.id} className="section site-container"><p className="kicker">Unsupported section: {section.key}</p></section>;
        }
        return (
          <div key={section.id}>
            <Component config={section.config} entries={entries} media={media} preview={preview} returnTo={returnTo} />
          </div>
        );
      })}
    </>
  );
}
