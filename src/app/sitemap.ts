import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getPublicSite, getSitemapEntries } from "@/server/public";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = await getPublicSite();
  if (!site) return [];
  const host = (await headers()).get("x-forwarded-host") ?? (await headers()).get("host") ?? "localhost:3000";
  const protocol = host.includes("localhost") ? "http" : "https";
  const origin = `${protocol}://${host}`;
  const paths = await getSitemapEntries(site.id);
  return paths.map((path) => ({
    url: `${origin}${path}`,
    changeFrequency: "weekly",
    priority: path === "/" ? 1 : 0.7,
  }));
}
