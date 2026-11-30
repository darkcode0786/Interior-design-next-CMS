import { jsonLd, seoMetadata } from "@/lib/seo";
import { RenderSections } from "@/components/site/sections";
import { getPublicPage, getPublicSite } from "@/server/public";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSite();
  if (!site) return {};
  const page = await getPublicPage(site.id, "__home__");
  return seoMetadata(page?.seo ?? site.seo, page?.title || site.name);
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const site = await getPublicSite();
  if (!site) return null;
  const page = await getPublicPage(site.id, "__home__");
  const query = await searchParams;
  if (!page) return <section className="section site-container"><h1 className="h1">This website has no published homepage.</h1></section>;
  const ld = jsonLd(page.seo.structuredData ?? site.seo.structuredData);
  return (
    <>
      {query.notice ? <p className="site-container pt-6 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="site-container pt-6 text-sm">{query.error}</p> : null}
      <RenderSections sections={page.sections} entries={page.entries} media={page.media} returnTo="/" />
      {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} /> : null}
    </>
  );
}
