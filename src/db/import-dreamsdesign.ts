import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

const BASE = "https://www.dreamsdesign.com.ua/";

type Project = { n: number; title: string; summary: string; images: string[] };

async function fetchText(path: string) {
  const response = await fetch(BASE + path, { headers: { "user-agent": "Mozilla/5.0" } });
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.text();
}

async function fetchBytes(path: string) {
  const response = await fetch(BASE + path, { headers: { "user-agent": "Mozilla/5.0" } });
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function plain(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function loadProjects(): Promise<Project[]> {
  const projects: Project[] = [];
  for (let n = 1; n <= 20; n += 1) {
    const file = `index_p${String(n).padStart(2, "0")}.html`;
    const html = await fetchText(file);
    const heading = html.match(/<h5[^>]*>([\s\S]*?)<\/h5>/i)?.[1] ?? "";
    const summary = plain(heading) || `DreamsDesign project ${n}`;
    const images = [...new Set([...html.matchAll(/src='(pics\/items\/[^']+\.jpg)'/g)].map((match) => match[1]))];
    const cover = images.find((image) => image.includes("_title")) ?? images[0];
    const rest = images.filter((image) => image !== cover).slice(0, 4);
    projects.push({ n, title: `Project ${String(n).padStart(2, "0")}`, summary, images: cover ? [cover, ...rest] : rest });
    console.log(`Read ${file}: ${summary.slice(0, 80)}`);
  }
  return projects;
}

async function main() {
  const projects = await loadProjects();
  const { and, eq } = await import("drizzle-orm");
  const { closeDb, withOwner } = await import("./client");
  const { putObject } = await import("../lib/storage");
  const {
    businessTypes,
    contentEntries,
    contentTypes,
    mediaAssets,
    mediaUsages,
    navigationItems,
    navigationMenus,
    pageSections,
    pages,
    sectionDefinitions,
    seoMetadata,
    users,
    websites,
  } = await import("./schema");
  const { provisionWebsite } = await import("../lib/apply-preset");

  try {
    await withOwner({}, async (db) => {
      const [existing] = await db.select().from(websites).where(eq(websites.slug, "dreamsdesign")).limit(1);
      if (existing) {
        await db.delete(websites).where(eq(websites.id, existing.id));
      }
      const [business] = await db.select().from(businessTypes).where(eq(businessTypes.slug, "interior-design-aluminium")).limit(1);
      const [admin] = await db.select().from(users).where(eq(users.email, (process.env.ADMIN_EMAIL || "admin@cms.local").toLowerCase())).limit(1);
      if (!business || !admin) throw new Error("Seed the CMS before importing DreamsDesign.");

      const website = await provisionWebsite(db, {
        name: "DreamsDesign",
        slug: "dreamsdesign",
        domain: "dreamsdesign.local",
        businessTypeId: business.id,
        status: "published",
        ownerUserId: admin.id,
      });

      const cache = new Map<string, string>();
      async function store(path: string, alt: string) {
        const hit = cache.get(path);
        if (hit) return hit;
        const body = await fetchBytes(path);
        const id = crypto.randomUUID();
        const key = `${website.id}/${id}.jpg`;
        await putObject(key, body);
        await db.insert(mediaAssets).values({
          id,
          websiteId: website.id,
          storageKey: key,
          filename: path.split("/").pop() ?? "image.jpg",
          mimeType: "image/jpeg",
          sizeBytes: body.length,
          alt,
        });
        cache.set(path, id);
        return id;
      }

      const heroId = await store("pics/pn053-01.jpg", "DreamsDesign interior");
      const styleFiles = [
        ["pics/st/st-artdeco.jpg", "Art Deco"],
        ["pics/st/st-minimalism.jpg", "Minimalism"],
        ["pics/st/st-loft.jpg", "Loft"],
        ["pics/st/st-contemporary.jpg", "Contemporary"],
        ["pics/st/st-scandinavian.jpg", "Scandinavian"],
        ["pics/st/st-hightech.jpg", "High-tech"],
        ["pics/st/st-modern.jpg", "Modern"],
        ["pics/st/st-provans.jpg", "Provence"],
      ] as const;
      const styleIds: string[] = [];
      for (const [file, label] of styleFiles) styleIds.push(await store(file, label));

      const [projectType] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, website.id), eq(contentTypes.slug, "projects"))).limit(1);
      const [serviceType] = await db.select().from(contentTypes).where(and(eq(contentTypes.websiteId, website.id), eq(contentTypes.slug, "services"))).limit(1);
      if (!projectType || !serviceType) throw new Error("Interior preset did not create projects and services.");

      const services = [
        ["Interior design", "Residential, public, and commercial interiors shaped around the chosen style and how the room is used."],
        ["Technical project", "Plans, drawings, elevations, and diagrams needed to carry out the renovation."],
        ["Renovation", "Priced and carried out against the approved project and visualisations."],
        ["Author supervision", "Material selection and site checks so the finished room matches the approved design."],
      ];
      for (const [title, summary] of services) {
        await db.insert(contentEntries).values({
          websiteId: website.id,
          contentTypeId: serviceType.id,
          title,
          slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
          status: "published",
          values: { summary, body: summary },
          searchText: `${title} ${summary}`,
          publishedAt: new Date(),
        });
      }

      for (const project of projects) {
        const ids: string[] = [];
        for (const image of project.images) ids.push(await store(image, project.summary));
        const [entry] = await db.insert(contentEntries).values({
          websiteId: website.id,
          contentTypeId: projectType.id,
          title: project.title,
          slug: `project-${String(project.n).padStart(2, "0")}`,
          status: "published",
          values: {
            summary: project.summary,
            location: "Kyiv",
            cover: ids[0] ?? "",
            gallery: ids.slice(1),
            body: project.summary,
          },
          searchText: `${project.title} ${project.summary}`,
          publishedAt: new Date(),
        }).returning();
        for (const [index, mediaId] of ids.entries()) {
          await db.insert(mediaUsages).values({
            websiteId: website.id,
            mediaId,
            entityType: "content_entry",
            entityId: entry.id,
            fieldKey: index === 0 ? "cover" : "gallery",
          });
        }
        console.log(`Stored ${project.title} (${ids.length} images)`);
      }

      const [home] = await db.select().from(pages).where(and(eq(pages.websiteId, website.id), eq(pages.isHomepage, true))).limit(1);
      if (!home) throw new Error("Homepage was not created.");
      await db.delete(pageSections).where(eq(pageSections.pageId, home.id));
      const definitions = await db.select().from(sectionDefinitions);
      const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
      const sections: { key: string; config: Record<string, unknown> }[] = [
        {
          key: "hero",
          config: {
            subtitle: "DreamsDesign",
            heading: "Interiors we would live in ourselves.",
            description: "Residential, public, and commercial interiors. Based in Kyiv, and working remotely.",
            backgroundImage: heroId,
            layout: "overlay",
            alignment: "left",
            themeVariant: "dark",
            primaryCta: { label: "Projects", href: "/projects" },
            secondaryCta: { label: "Services", href: "/services" },
          },
        },
        {
          key: "about",
          config: {
            kicker: "Studio",
            heading: "Design is a way of thinking, not only a job.",
            body: "The studio stays in contact from the first meeting through the end of the renovation. Advice on materials is part of the work.",
            layout: "stacked",
            themeVariant: "light",
          },
        },
        {
          key: "services",
          config: {
            kicker: "Services",
            heading: "From the concept to the site",
            contentTypeSlug: "services",
            excerptField: "summary",
            layout: "numbered",
            themeVariant: "muted",
          },
        },
        {
          key: "projects",
          config: {
            kicker: "Work",
            heading: "Selected interiors",
            contentTypeSlug: "projects",
            imageField: "cover",
            excerptField: "summary",
            layout: "grid",
            limit: 8,
            themeVariant: "light",
          },
        },
        {
          key: "cta",
          config: {
            heading: "Tell us about the room.",
            text: "Kyiv, Ukraine. +38 077 007 07 50.",
            themeVariant: "accent",
            primaryCta: { label: "Contact", href: "/contact" },
          },
        },
      ];
      let order = 0;
      for (const section of sections) {
        await db.insert(pageSections).values({
          websiteId: website.id,
          pageId: home.id,
          sectionDefinitionId: byKey.get(section.key)?.id,
          sectionKey: section.key,
          sortOrder: order++,
          config: section.config,
        });
      }

      async function addPage(title: string, slug: string, pageSectionsConfig: { key: string; config: Record<string, unknown> }[]) {
        const [page] = await db.insert(pages).values({
          websiteId: website.id,
          title,
          slug,
          status: "published",
          isHomepage: false,
          publishedAt: new Date(),
        }).returning();
        await db.insert(seoMetadata).values({ websiteId: website.id, entityType: "page", entityId: page.id, title, description: "" });
        let sort = 0;
        for (const section of pageSectionsConfig) {
          await db.insert(pageSections).values({
            websiteId: website.id,
            pageId: page.id,
            sectionDefinitionId: byKey.get(section.key)?.id,
            sectionKey: section.key,
            sortOrder: sort++,
            config: section.config,
          });
        }
      }

      await addPage("Projects", "projects", [{
        key: "projects",
        config: { kicker: "Portfolio", heading: "All projects", contentTypeSlug: "projects", imageField: "cover", excerptField: "summary", layout: "grid", limit: 24, themeVariant: "light" },
      }]);
      await addPage("Services", "services", [{
        key: "services",
        config: { kicker: "Offer", heading: "Services and scope", contentTypeSlug: "services", excerptField: "summary", layout: "numbered", themeVariant: "light" },
      }]);
      await addPage("Styles", "styles", [{
        key: "gallery",
        config: { heading: "Styles", intro: "Art Deco, minimalism, loft, contemporary, Scandinavian, high-tech, modern, and Provence.", images: styleIds, layout: "grid", themeVariant: "light" },
      }]);
      await addPage("About", "about", [{
        key: "about",
        config: { kicker: "About", heading: "A studio that stays on the line.", body: "DreamsDesign designs living, public, and commercial interiors, prepares the technical drawings, and can supervise the renovation so the room matches the approved design.", layout: "stacked", themeVariant: "light" },
      }]);
      await addPage("Contact", "contact", [{
        key: "contact",
        config: { kicker: "Contact", heading: "Write to the studio", email: "hello@dreamsdesign.example", phone: "+38 077 007 07 50", address: "Kyiv, Ukraine", submitLabel: "Send", layout: "split", themeVariant: "light" },
      }]);

      const menus = await db.select().from(navigationMenus).where(eq(navigationMenus.websiteId, website.id));
      const sitePages = await db.select().from(pages).where(eq(pages.websiteId, website.id));
      const pageBySlug = new Map(sitePages.map((page) => [page.slug, page]));
      const links = [["Home", "home"], ["Projects", "projects"], ["Services", "services"], ["Styles", "styles"], ["About", "about"], ["Contact", "contact"]] as const;
      for (const menu of menus) {
        await db.delete(navigationItems).where(eq(navigationItems.menuId, menu.id));
        let itemOrder = 0;
        for (const [label, slug] of links) {
          const page = pageBySlug.get(slug);
          if (!page) continue;
          await db.insert(navigationItems).values({
            websiteId: website.id,
            menuId: menu.id,
            label,
            linkType: "page",
            pageId: page.id,
            sortOrder: itemOrder++,
            isVisible: true,
          });
        }
      }
      console.log(`DreamsDesign imported as ${website.slug} (${cache.size} images).`);
    });
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
