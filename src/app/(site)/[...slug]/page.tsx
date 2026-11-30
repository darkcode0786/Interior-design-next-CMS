import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomeBlocks, RenderSections } from "@/components/site/sections";
import { Breadcrumb } from "@/components/site/breadcrumb";
import { ServiceDetail, locationFaqs } from "@/components/site/service-detail";
import { renderMarkdown } from "@/lib/markdown";
import { jsonLd, faqsOf, seoMetadata, serviceSchema } from "@/lib/seo";
import { safeHref } from "@/lib/safe-url";
import { getDetail, getHomeShared, getListing, getPublicPage, getPublicSite } from "@/server/public";

type Params = { slug: string[] };
type Query = { notice?: string; error?: string; category?: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const site = await getPublicSite();
  if (!site) return {};
  const { slug } = await params;
  const path = slug.join("/");
  const page = await getPublicPage(site.id, path);
  if (page) return seoMetadata(page.seo, page.title);
  if (slug.length === 1) {
    const listing = await getListing(site.id, slug[0]);
    if (listing) return seoMetadata(listing.seo, listing.type.name);
  }
  if (slug.length === 2) {
    const detail = await getDetail(site.id, slug[0], slug[1]);
    if (detail) return seoMetadata(detail.seo, detail.entry.title);
  }
  return { title: "Not found" };
}

function valueHtml(type: string, value: unknown, media: Record<string, { url: string; alt: string }>) {
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) return null;
  if (type === "richtext") return <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(String(value)) }} />;
  if (type === "image" || type === "file") {
    const asset = typeof value === "string" ? media[value] : undefined;
    if (!asset) return null;
    return type === "image" ? <img src={asset.url} alt={asset.alt} className="w-full" /> : <a href={asset.url}>{asset.alt || "File"}</a>;
  }
  if (type === "images" && Array.isArray(value)) {
    return <div className="grid grid-cols-2 gap-3">{value.map((id) => media[String(id)] ? <img key={String(id)} src={media[String(id)].url} alt={media[String(id)].alt} /> : null)}</div>;
  }
  if (type === "url") {
    const href = safeHref(value);
    return href ? <a className="underline" href={href}>{href}</a> : null;
  }
  if (type === "boolean") return <p>{value === true || value === "true" ? "Yes" : "No"}</p>;
  if (typeof value === "object") return <p className="whitespace-pre-line">{JSON.stringify(value)}</p>;
  return <p className="whitespace-pre-line">{String(value)}</p>;
}

export default async function DynamicPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Query> }) {
  const site = await getPublicSite();
  if (!site) notFound();
  const { slug } = await params;
  const query = await searchParams;
  const path = slug.join("/");
  const page = await getPublicPage(site.id, path);
  if (page) {
    const ld = jsonLd(page.seo.structuredData);
    return (
      <>
        {query.notice ? <p className="site-container pt-6 text-sm">{query.notice}</p> : null}
        {query.error ? <p className="site-container pt-6 text-sm">{query.error}</p> : null}
        <Breadcrumb items={[{ label: "Home", href: "/" }, { label: page.title }]} />
        <RenderSections sections={page.sections} entries={page.entries} media={page.media} returnTo={`/${path}`} />
        <HomeBlocks shared={await getHomeShared(site.id)} skip={page.sections.map((section) => section.key)} />
        {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} /> : null}
      </>
    );
  }

  if (slug.length === 1) {
    const listing = await getListing(site.id, slug[0]);
    if (listing) {
      const entries = query.category ? listing.entries.filter((entry) => entry.categorySlugs.includes(query.category!)) : listing.entries;
      return (
        <>
          <Breadcrumb items={[{ label: "Home", href: "/" }, { label: listing.type.name }]} />
          <section className="section">
          <div className="site-container">
            <h1 className="h1">{listing.type.name}</h1>
            {listing.type.description ? <p className="mt-4 max-w-2xl opacity-75">{listing.type.description}</p> : null}
            {listing.categories.length ? (
              <ul className="mt-6 flex flex-wrap gap-2 text-sm">
                <li><a className="border border-current/15 px-3 py-1" href={`/${listing.type.slug}`}>All</a></li>
                {listing.categories.map((category) => (
                  <li key={category.slug}><a className="border border-current/15 px-3 py-1" href={`/${listing.type.slug}?category=${category.slug}`}>{category.name}</a></li>
                ))}
              </ul>
            ) : null}
            <div className={`mt-10 grid gap-5 ${listing.type.listLayout === "list" ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
              {entries.map((entry) => {
                const imageId = String(entry.values[listing.type.imageField] ?? entry.values.image ?? entry.values.cover ?? "");
                const image = listing.media[imageId];
                return (
                  <a key={entry.id} href={`/${listing.type.slug}/${entry.slug}`} className="block">
                    {image ? <img src={image.url} alt={image.alt} className="aspect-[4/5] w-full object-cover" /> : <div className="aspect-[4/5] bg-[var(--color-secondary)]" />}
                    <h2 className="mt-4 font-heading text-3xl">{entry.title}</h2>
                    <p className="mt-2 text-sm opacity-70">{String(entry.values[listing.type.excerptField] ?? "")}</p>
                  </a>
                );
              })}
            </div>
          </div>
        </section>
          <HomeBlocks shared={await getHomeShared(site.id)} />
        </>
      );
    }
  }

  if (slug.length === 2) {
    const detail = await getDetail(site.id, slug[0], slug[1]);
    if (detail) {
      const coverId = String(detail.entry.values[detail.type.imageField] ?? "");
      const cover = detail.media[coverId];
      const faqs = faqsOf(detail.entry.values.faqs);
      const rating = String(detail.entry.values.rating ?? "");
      const reviewCount = String(detail.entry.values.reviewCount ?? "");
      const area = String(detail.entry.values.city ?? "");
      const description = String(detail.entry.values.summary ?? detail.entry.values.body ?? "");
      const auto = serviceSchema({
        name: detail.entry.title,
        description,
        urlPath: `/${detail.type.slug}/${detail.entry.slug}`,
        image: cover?.url,
        area,
        rating,
        reviewCount,
        faqs,
      });
      const ld = jsonLd(detail.seo.structuredData ?? auto);
      const hidden = new Set([detail.type.imageField, "faqs", "rating", "reviewCount", "serviceSlug", "city"]);
      const areas = Array.isArray(detail.areas) ? detail.areas : [];
      if (detail.type.slug === "services") {
        return (
          <article>
            <Breadcrumb items={[{ label: "Home", href: "/" }, { label: detail.type.name, href: "/services" }, { label: detail.entry.title }]} />
            <ServiceDetail
              title={detail.entry.title}
              slug={detail.entry.slug}
              summary={description}
              cover={cover}
              rating={rating}
              reviewCount={reviewCount}
              faqs={faqs}
              areas={areas}
              services={[detail.entry, ...detail.related].sort((a, b) => a.title.localeCompare(b.title))}
              media={detail.media}
              imageField={detail.type.imageField}
              notice={query.notice}
              error={query.error}
              returnTo={`/${detail.type.slug}/${detail.entry.slug}`}
              shared={await getHomeShared(site.id)}
            />
            {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} /> : null}
          </article>
        );
      }
      if (detail.type.slug === "service-areas") {
        const city = String(detail.entry.values.city ?? "");
        const serviceSlug = String(detail.entry.values.serviceSlug ?? "");
        const catalog = detail.catalog ?? [];
        const service = catalog.find((item) => item.slug === serviceSlug);
        const serviceName = service?.title ?? detail.entry.title;
        return (
          <article>
            <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Services", href: "/services" }, { label: detail.entry.title }]} />
            <ServiceDetail
              title={detail.entry.title}
              slug={serviceSlug || "interior-design"}
              summary={description}
              cover={cover}
              rating={rating}
              reviewCount={reviewCount}
              faqs={locationFaqs(serviceName, city, serviceSlug)}
              areas={[]}
              services={catalog}
              media={detail.media}
              imageField="image"
              notice={query.notice}
              error={query.error}
              returnTo={`/${detail.type.slug}/${detail.entry.slug}`}
              shared={await getHomeShared(site.id)}
            />
            {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} /> : null}
          </article>
        );
      }
      return (
        <article>
          <Breadcrumb items={[{ label: "Home", href: "/" }, { label: detail.type.name, href: `/${detail.type.slug}` }, { label: detail.entry.title }]} />
          <header className="section">
            <div className="site-container">
              <h1 className="h1 max-w-4xl">{detail.entry.title}</h1>
              {rating ? <p className="mt-4 text-sm">Rated {rating} / 5{reviewCount ? ` from ${reviewCount} reviews` : ""}</p> : null}
            </div>
          </header>
          {cover ? <img src={cover.url} alt={cover.alt} className="max-h-[70svh] w-full object-cover" /> : null}
          <div className="section">
            <div className="site-container grid max-w-3xl gap-8">
              {detail.fields.filter((field) => !hidden.has(field.key)).map((field) => {
                const html = valueHtml(field.fieldType, detail.entry.values[field.key], detail.media);
                if (!html) return null;
                return (
                  <div key={field.key}>
                    <p className="kicker">{field.label}</p>
                    <div className="mt-3">{html}</div>
                  </div>
                );
              })}
            </div>
          </div>
          {detail.related.length ? (
            <section className="section border-t border-current/10">
              <div className="site-container">
                <h2 className="h3">More {detail.type.name.toLowerCase()}</h2>
                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  {detail.related.slice(0, 3).map((entry) => (
                    <a key={entry.id} href={`/${detail.type.slug}/${entry.slug}`} className="border-t border-current/15 pt-3 font-heading text-2xl">{entry.title}</a>
                  ))}
                </div>
              </div>
            </section>
          ) : null}
          {faqs.length ? (
            <section className="section border-t border-current/10">
              <div className="site-container max-w-3xl">
                <h2 className="h2">Questions</h2>
                {faqs.map((faq) => (
                  <details key={faq.question} className="border-t border-current/15 py-4">
                    <summary className="cursor-pointer font-heading text-2xl">{faq.question}</summary>
                    <p className="mt-3 opacity-75">{faq.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          ) : null}
          {areas.length ? (
            <section className="section border-t border-current/10">
              <div className="site-container">
                <h2 className="h3">This service by city</h2>
                <ul className="mt-6 flex flex-wrap gap-2 text-sm">
                  {areas.map((areaLink) => (
                    <li key={areaLink.slug}><a className="border border-current/15 px-3 py-2" href={`/service-areas/${areaLink.slug}`}>{areaLink.title}</a></li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}
          <HomeBlocks shared={await getHomeShared(site.id)} />
          <section className="section band-dark">
            <div className="site-container">
              <h2 className="h2">Start this project</h2>
              <a className="btn mt-6" href="/contact">Contact the studio</a>
            </div>
          </section>
          {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} /> : null}
        </article>
      );
    }
  }

  notFound();
}
