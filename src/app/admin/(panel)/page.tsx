import { and, count, eq } from "drizzle-orm";
import Link from "next/link";
import { withContext } from "@/db/client";
import { contentEntries, contentTypes, enquiries } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { Card, CardContent } from "@/components/ui/card";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Overview" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) return <Title title="DreamsDesign" text="The site is not ready." />;
  const totals = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    async function entries(slug: string) {
      const [row] = await db.select({ value: count() }).from(contentEntries)
        .innerJoin(contentTypes, eq(contentTypes.id, contentEntries.contentTypeId))
        .where(and(eq(contentEntries.websiteId, website.id), eq(contentTypes.slug, slug)));
      return row?.value ?? 0;
    }
    const [enquiryCount] = await db.select({ value: count() }).from(enquiries).where(eq(enquiries.websiteId, website.id));
    return {
      services: await entries("services"),
      locations: await entries("service-areas"),
      projects: await entries("projects"),
      enquiries: enquiryCount?.value ?? 0,
    };
  });
  const cards = [
    ["Services", totals.services, "/admin/content/services"],
    ["Locations", totals.locations, "/admin/content/service-areas"],
    ["Projects", totals.projects, "/admin/content/projects"],
    ["Styles", "Upload", "/admin/styles"],
    ["Enquiries", totals.enquiries, "/admin/enquiries"],
  ];
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title={website.name} text="Services, location pages, and the enquiries sent from the site." />
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map(([label, value, href]) => (
          <Link key={String(label)} href={String(href)}>
            <Card>
              <CardContent className="p-6">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-2 font-admin-serif text-4xl">{value}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
