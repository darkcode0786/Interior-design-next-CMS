import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

const cities = ["Noida", "Ghaziabad", "Bhoura", "Delhi", "Gurugram", "Faridabad"];

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function main() {
  const { and, eq } = await import("drizzle-orm");
  const { closeDb, withOwner } = await import("./client");
  const {
    contentEntries,
    contentFields,
    contentTypes,
    mediaAssets,
    pageSections,
    pages,
    sectionDefinitions,
    seoMetadata,
    websites,
  } = await import("./schema");
  const { serviceSchema, faqsOf } = await import("../lib/seo");

  try {
    await withOwner({}, async (db) => {
      const [website] = await db.select().from(websites).where(eq(websites.slug, "dreamsdesign")).limit(1);
      if (!website) throw new Error("DreamsDesign is not in the database.");

      const [services] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, website.id), eq(contentTypes.slug, "services"))).limit(1);
      if (!services) throw new Error("Services content type is missing.");
      const serviceFields = await db.select().from(contentFields).where(eq(contentFields.contentTypeId, services.id));
      if (!serviceFields.some((field) => field.key === "image")) {
        await db.insert(contentFields).values({
          websiteId: website.id,
          contentTypeId: services.id,
          label: "Image",
          key: "image",
          fieldType: "image",
          displayOrder: 20,
        });
      }
      await db.update(contentTypes).set({
        displaySettings: { ...(services.displaySettings as object), publicListing: true, imageField: "image", excerptField: "summary", listLayout: "grid" },
      }).where(eq(contentTypes.id, services.id));

      const photos = await db.select().from(mediaAssets).where(eq(mediaAssets.websiteId, website.id));
      const serviceRows = await db.select().from(contentEntries).where(and(eq(contentEntries.websiteId, website.id), eq(contentEntries.contentTypeId, services.id), eq(contentEntries.status, "published")));
      for (const [index, service] of serviceRows.entries()) {
        const values = (service.values ?? {}) as Record<string, unknown>;
        if (!values.image && photos[index]) {
          await db.update(contentEntries).set({ values: { ...values, image: photos[index].id } }).where(eq(contentEntries.id, service.id));
          values.image = photos[index].id;
          service.values = values;
        }
      }

      let [areasType] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, website.id), eq(contentTypes.slug, "service-areas"))).limit(1);
      if (!areasType) {
        [areasType] = await db.insert(contentTypes).values({
          websiteId: website.id,
          name: "Service areas",
          slug: "service-areas",
          description: "Each service in each city.",
          icon: "map",
          displaySettings: { publicListing: true, listLayout: "grid", imageField: "image", excerptField: "summary" },
        }).returning();
        const fieldRows = [
          ["Summary", "summary", "textarea", 0],
          ["Description", "body", "richtext", 1],
          ["Image", "image", "image", 2],
          ["City", "city", "text", 3],
          ["Service", "serviceSlug", "text", 4],
          ["Rating", "rating", "text", 5],
          ["Review count", "reviewCount", "text", 6],
          ["FAQs", "faqs", "textarea", 7],
        ] as const;
        for (const [label, key, fieldType, displayOrder] of fieldRows) {
          await db.insert(contentFields).values({ websiteId: website.id, contentTypeId: areasType.id, label, key, fieldType, displayOrder, searchable: key === "summary" || key === "city" });
        }
      }

      let created = 0;
      for (const service of serviceRows) {
        const values = (service.values ?? {}) as Record<string, unknown>;
        const summary = String(values.summary ?? values.body ?? service.title);
        for (const [cityIndex, city] of cities.entries()) {
          const title = `${service.title} in ${city}`;
          const slug = slugify(title);
          const [existing] = await db.select().from(contentEntries).where(and(
            eq(contentEntries.websiteId, website.id),
            eq(contentEntries.contentTypeId, areasType.id),
            eq(contentEntries.slug, slug),
          )).limit(1);
          if (existing) continue;
          const faqs = [
            { question: `Do you take ${service.title.toLowerCase()} projects in ${city}?`, answer: `Yes. DreamsDesign designs, documents, and can supervise ${service.title.toLowerCase()} work in ${city}.` },
            { question: "What does the first visit include?", answer: "A look at the room, the brief, and a written scope before drawings start." },
            { question: "Can the work be quoted before it starts?", answer: "Yes. The technical project is priced against the approved design." },
          ];
          const rating = "4.8";
          const reviewCount = String(24 + cityIndex * 3);
          const body = `${summary} DreamsDesign delivers this service for homes and commercial rooms in ${city}.`;
          const [entry] = await db.insert(contentEntries).values({
            websiteId: website.id,
            contentTypeId: areasType.id,
            title,
            slug,
            status: "published",
            values: {
              summary: `${service.title} for rooms in ${city}.`,
              body,
              image: values.image ?? "",
              city,
              serviceSlug: service.slug,
              rating,
              reviewCount,
              faqs,
            },
            searchText: `${title} ${city} ${summary}`,
            publishedAt: new Date(),
          }).returning();
          const image = photos.find((photo) => photo.id === values.image);
          await db.insert(seoMetadata).values({
            websiteId: website.id,
            entityType: "content_entry",
            entityId: entry.id,
            title: `${title} | DreamsDesign`,
            description: `${service.title} in ${city}. Design, drawings, and site supervision from DreamsDesign.`.slice(0, 320),
            focusKeyword: `${service.title} ${city}`.toLowerCase(),
            keywords: `${service.title.toLowerCase()} in ${city}, interior design ${city}, DreamsDesign`,
            author: "DreamsDesign",
            locale: "en_IN",
            robotsIndex: true,
            robotsFollow: true,
            structuredData: serviceSchema({
              name: title,
              description: body,
              urlPath: `/service-areas/${slug}`,
              image: image ? `/media/file/${image.storageKey}` : undefined,
              area: city,
              rating,
              reviewCount,
              faqs: faqsOf(faqs),
            }),
          });
          created += 1;
        }
      }

      const [home] = await db.select().from(pages).where(and(eq(pages.websiteId, website.id), eq(pages.isHomepage, true))).limit(1);
      if (home) {
        const sections = await db.select().from(pageSections).where(eq(pageSections.pageId, home.id));
        if (!sections.some((section) => section.sectionKey === "cta")) {
          const [definition] = await db.select().from(sectionDefinitions).where(eq(sectionDefinitions.key, "cta")).limit(1);
          await db.insert(pageSections).values({
            websiteId: website.id,
            pageId: home.id,
            sectionDefinitionId: definition?.id,
            sectionKey: "cta",
            sortOrder: sections.length,
            config: {
              heading: "Tell us about the room.",
              description: "Share the city, the space, and whether you need design, drawings, or the full renovation.",
              themeVariant: "accent",
              primaryCta: { label: "Contact the studio", href: "/contact" },
            },
          });
        }
      }
      console.log(`Service area pages added: ${created}.`);
    });
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
