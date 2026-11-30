import type { ReactNode } from "react";
import type { Metadata } from "next";
import { SiteFrame } from "@/components/site/frame";
import { seoMetadata } from "@/lib/seo";
import { getPublicSite } from "@/server/public";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const site = await getPublicSite();
    if (!site) return { title: "Meridian" };
    return {
      ...seoMetadata(site.seo, site.name),
      title: { default: site.seo.title || site.name, template: `%s · ${site.name}` },
      icons: site.faviconUrl ? { icon: site.faviconUrl } : undefined,
    };
  } catch {
    return { title: "Meridian" };
  }
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  try {
    const site = await getPublicSite();
    if (!site) {
      return (
        <main className="mx-auto max-w-xl px-6 py-24">
          <p className="text-xs uppercase tracking-[0.2em] text-[#8a8175]">Meridian</p>
          <h1 className="mt-3 font-serif text-5xl">No published website for this domain.</h1>
          <p className="mt-4 text-[#5c564e]">Set DATABASE_URL to Neon Postgres, run npm run db:setup, then publish a website whose domain matches this host.</p>
        </main>
      );
    }
    return <SiteFrame site={site}>{children}</SiteFrame>;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database unavailable.";
    return (
      <main className="mx-auto max-w-xl px-6 py-24">
        <p className="text-xs uppercase tracking-[0.2em] text-[#8a8175]">Meridian</p>
        <h1 className="mt-3 font-serif text-5xl">The CMS database is not ready.</h1>
        <p className="mt-4 text-[#5c564e]">{message}</p>
      </main>
    );
  }
}
