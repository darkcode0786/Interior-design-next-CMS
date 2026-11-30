import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

async function main() {
  const bcrypt = await import("bcryptjs");
  const { and, eq } = await import("drizzle-orm");
  const { closeDb, withOwner } = await import("./client");
  const {
    activityLogs,
    categories,
    contentEntries,
    contentTypes,
    entryCategories,
    navigationItems,
    navigationMenus,
    pageSections,
    pages,
    sectionDefinitions,
    seoMetadata,
    users,
    permissions,
    roles,
    rolePermissions,
    websites,
    mediaAssets,
    businessTypes,
  } = await import("./schema");
  const { BUSINESS_PRESETS } = await import("../lib/business-presets");
  const { PERMISSIONS, ROLE_PERMISSIONS } = await import("../lib/permissions");
  const { ensureMembership, provisionWebsite, syncSystemCatalog, upsertBusinessPreset } = await import("../lib/apply-preset");
  const { slugify } = await import("../lib/slug");
  const { putObject } = await import("../lib/storage");

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@cms.local").toLowerCase();
  const editorEmail = (process.env.EDITOR_EMAIL || "editor@cms.local").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "ChangeMe!2026";
  const editorPassword = process.env.EDITOR_PASSWORD || "Editor!2026";
  const overwrite = process.env.SEED_OVERWRITE === "on";

  try {
    await withOwner({ }, async (db) => {
      const permissionIds = new Map<string, string>();
      for (const [key, description] of PERMISSIONS) {
        const [existing] = await db.select().from(permissions).where(eq(permissions.key, key)).limit(1);
        if (existing) permissionIds.set(key, existing.id);
        else {
          const [created] = await db.insert(permissions).values({ key, description }).returning();
          permissionIds.set(key, created.id);
        }
      }
      for (const [slug, keys] of Object.entries(ROLE_PERMISSIONS)) {
        const [existing] = await db.select().from(roles).where(eq(roles.slug, slug)).limit(1);
        const role = existing ?? (await db.insert(roles).values({
          name: slug[0].toUpperCase() + slug.slice(1),
          slug,
        }).returning())[0];
        for (const key of keys) {
          const permissionId = permissionIds.get(key);
          if (!permissionId) continue;
          const [link] = await db.select().from(rolePermissions).where(and(
            eq(rolePermissions.roleId, role.id),
            eq(rolePermissions.permissionId, permissionId),
          )).limit(1);
          if (!link) await db.insert(rolePermissions).values({ roleId: role.id, permissionId });
        }
      }

      async function ensureUser(email: string, name: string, password: string, platform: boolean) {
        const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
        if (existing) return existing;
        const [created] = await db.insert(users).values({
          email,
          name,
          passwordHash: await bcrypt.hash(password, 10),
          isPlatformAdmin: platform,
        }).returning();
        return created;
      }

      const admin = await ensureUser(adminEmail, "Platform Admin", adminPassword, true);
      const editor = await ensureUser(editorEmail, "Studio Editor", editorPassword, false);

      await syncSystemCatalog(db);
      for (const preset of BUSINESS_PRESETS) await upsertBusinessPreset(db, preset, overwrite);

      const businessBySlug = new Map((await db.select().from(businessTypes)).map((row) => [row.slug, row]));

      async function ensureSite(input: { name: string; slug: string; domain: string; businessSlug: string }) {
        const [existing] = await db.select().from(websites).where(eq(websites.slug, input.slug)).limit(1);
        if (existing) return existing;
        const business = businessBySlug.get(input.businessSlug);
        if (!business) throw new Error(`Missing business type ${input.businessSlug}`);
        return provisionWebsite(db, {
          name: input.name,
          slug: input.slug,
          domain: input.domain,
          businessTypeId: business.id,
          status: "published",
          ownerUserId: admin.id,
        });
      }

      const modura = await ensureSite({
        name: "Modura Atelier",
        slug: "modura-atelier",
        domain: "localhost",
        businessSlug: "interior-design-aluminium",
      });
      const harbor = await ensureSite({
        name: "Harbor & Co",
        slug: "harbor-and-co",
        domain: "harbor.local",
        businessSlug: "professional-services",
      });
      await ensureMembership(db, modura.id, admin.id, "owner");
      await ensureMembership(db, harbor.id, admin.id, "owner");
      await ensureMembership(db, modura.id, editor.id, "editor");

      await seedModura(db, modura.id);
      await seedHarbor(db, harbor.id);

      async function seedModura(database: typeof db, websiteId: string) {
        const [already] = await database.select().from(contentEntries).where(eq(contentEntries.websiteId, websiteId)).limit(1);
        if (already) return;
        const types = await database.select().from(contentTypes).where(eq(contentTypes.websiteId, websiteId));
        const typeId = new Map(types.map((type) => [type.slug, type.id]));
        const cats = await database.select().from(categories).where(eq(categories.websiteId, websiteId));
        const catId = new Map(cats.map((category) => [category.slug, category.id]));
        const panels = await artwork(database, websiteId, "Panels", "#1a1814", "#8d6744");
        const metal = await artwork(database, websiteId, "Metal", "#2a2722", "#d9c7ae");
        const timber = await artwork(database, websiteId, "Timber", "#6b4a32", "#efe8dc");
        const plaster = await artwork(database, websiteId, "Plaster", "#e7dfd4", "#1a1814");

        const projectType = typeId.get("projects");
        const serviceType = typeId.get("services");
        const materialType = typeId.get("materials");
        const quoteType = typeId.get("testimonials");
        if (!projectType || !serviceType || !materialType || !quoteType) return;

        await entry(database, websiteId, projectType, "Courtyard House", {
          summary: "A teak screen and bronze aluminium gate drawn to the same module.",
          location: "Ahmedabad",
          year: "2025",
          cover: panels,
          body: "The courtyard is closed by a timber screen. The street gate uses the same rhythm in aluminium.",
        }, [catId.get("aluminium-gates"), catId.get("wooden-panels")]);
        await entry(database, websiteId, projectType, "Gallery Gate", {
          summary: "A pivoting aluminium gate with a stone court behind it.",
          location: "Surat",
          year: "2024",
          cover: metal,
          body: "The gate is the facade. Inside, the court is left bare.",
        }, [catId.get("aluminium-gates")]);
        await entry(database, websiteId, projectType, "River Apartment", {
          summary: "A wardrobe wall and sliding screens for a narrow living room.",
          location: "Mumbai",
          year: "2025",
          cover: timber,
          body: "Storage takes one wall. The screens slide only as far as the light needs.",
        }, [catId.get("custom-furniture"), catId.get("wooden-panels")]);
        await entry(database, websiteId, projectType, "Studio Loft", {
          summary: "A fluted panel wall and a single oak table.",
          location: "Pune",
          year: "2023",
          cover: plaster,
          body: "The wall is PVC fluting, stained to sit with the oak rather than imitate it.",
        }, [catId.get("pvc-panels"), catId.get("custom-furniture")]);

        for (const [title, summary] of [
          ["Interior composition", "Plans, finishes, and the order of a room."],
          ["Aluminium fabrication", "Gates, railings, windows, and doors made to the drawing."],
          ["Custom furniture", "Tables, storage, and fitted pieces from the same workshop."],
          ["Wooden panelling", "Slat, fluted, and flat panels in timber and timber-like finishes."],
        ] as const) {
          await entry(database, websiteId, serviceType, title, { summary, body: summary }, []);
        }

        const materialRows: [string, string, string, string][] = [
          ["Teak slat panel", "Open slats with a dark oil.", "Oiled teak", "wooden-panels"],
          ["Fluted PVC panel", "A vertical flute that takes a stain.", "Matte flute", "pvc-panels"],
          ["Linen wallpaper", "A paper with a visible weave.", "Natural", "wallpaper"],
          ["Oak writing table", "A two-pedestal table with a leather top.", "White oak", "custom-furniture"],
          ["Bronze gate", "A pivot gate with a solid lower panel.", "Bronze anodised", "aluminium-gates"],
          ["Handrail", "A round aluminium rail on square posts.", "Satin", "aluminium-railings"],
          ["Casement window", "Slim aluminium casements.", "Black", "aluminium-windows"],
          ["Pivot door", "A full-height aluminium door.", "Bronze", "aluminium-doors"],
        ];
        for (const [title, summary, finish, category] of materialRows) {
          await entry(database, websiteId, materialType, title, {
            summary,
            finish,
            image: category.includes("aluminium") ? metal : timber,
          }, [catId.get(category)]);
        }

        await entry(database, websiteId, quoteType, "Meera S.", {
          quote: "The gate and the interior were finally one drawing, not two contractors.",
          role: "Homeowner",
          organization: "Ahmedabad",
        }, []);
        await entry(database, websiteId, quoteType, "Arun P.", {
          quote: "They treated the aluminium with the same care as the oak.",
          role: "Architect",
          organization: "Surat",
        }, []);
        await entry(database, websiteId, quoteType, "Leela & Co.", {
          quote: "The loft wall is quiet. It does not pretend to be timber, and it does not need to.",
          role: "Studio",
          organization: "Pune",
        }, []);

        await ensurePage(database, websiteId, "About", "about", [
          { key: "about", config: { kicker: "Studio", heading: "A workshop that still draws.", body: "Modura Atelier is the demo website for this CMS. The practice copy lives in the database, not in a hardcoded homepage.", layout: "stacked", themeVariant: "light" } },
          { key: "process", config: { kicker: "Method", heading: "Four steps", steps: [{ title: "Consult", description: "A visit and a measure." }, { title: "Draw", description: "One set of drawings." }, { title: "Make", description: "Timber and metal together." }, { title: "Install", description: "Fitted, then left alone." }] } },
        ]);
        await ensurePage(database, websiteId, "Projects", "projects", [
          { key: "hero", config: { subtitle: "Work", heading: "Selected projects", description: "Rooms, gates, and furniture from the same bench.", layout: "centered", themeVariant: "muted" } },
          { key: "projects", config: { contentTypeSlug: "projects", imageField: "cover", excerptField: "summary", layout: "editorial", limit: 8 } },
        ]);
        await ensurePage(database, websiteId, "Services", "services", [
          { key: "hero", config: { subtitle: "Scope", heading: "The work we take on", layout: "split", themeVariant: "light" } },
          { key: "services", config: { contentTypeSlug: "services", excerptField: "summary", layout: "numbered", limit: 6 } },
        ]);
        await ensurePage(database, websiteId, "Contact", "contact", [
          { key: "contact", config: { kicker: "Brief", heading: "Write to the studio", description: "Tell us the city, the room, and whether the work is timber, aluminium, or both.", email: "studio@modura.example", phone: "+91 79 0000 0000", address: "Workshop 4, Ellisbridge\nAhmedabad", submitLabel: "Send the brief", layout: "split" } },
          { key: "faq", config: { heading: "Before the first visit", items: [{ question: "Do you work outside Gujarat?", answer: "Yes. Drawings can start remotely. Installation is scheduled with the site." }, { question: "Can the metal and the furniture be one order?", answer: "That is the point of the practice." }] } },
        ]);

        await fillMenus(database, websiteId, [
          ["Home", "home"],
          ["Projects", "projects"],
          ["Services", "services"],
          ["Materials", "materials"],
          ["About", "about"],
          ["Contact", "contact"],
        ]);

        await database.update(seoMetadata).set({
          title: "Modura Atelier",
          description: "Interior design and aluminium works. A demo website generated by Meridian CMS.",
          focusKeyword: "interior design aluminium",
          structuredData: {
            "@context": "https://schema.org",
            "@type": "InteriorDesigner",
            name: "Modura Atelier",
            description: "Interior design and aluminium fabrication.",
          },
        }).where(and(eq(seoMetadata.entityType, "website"), eq(seoMetadata.entityId, websiteId)));

        const heroMedia = panels;
        const home = (await database.select().from(pages).where(and(eq(pages.websiteId, websiteId), eq(pages.isHomepage, true))).limit(1))[0];
        if (home) {
          const sections = await database.select().from(pageSections).where(eq(pageSections.pageId, home.id));
          for (const section of sections) {
            if (section.sectionKey === "hero" || section.sectionKey === "about") {
              const config = { ...(section.config as Record<string, unknown>), [section.sectionKey === "hero" ? "backgroundImage" : "image"]: heroMedia };
              await database.update(pageSections).set({ config, updatedAt: new Date() }).where(eq(pageSections.id, section.id));
            }
          }
        }
        await database.insert(activityLogs).values({
          websiteId,
          action: "seed.demo",
          entityType: "website",
          entityId: websiteId,
          metadata: { slug: "modura-atelier" },
        });
      }

      async function seedHarbor(database: typeof db, websiteId: string) {
        const [already] = await database.select().from(contentEntries).where(eq(contentEntries.websiteId, websiteId)).limit(1);
        if (already) return;
        const types = await database.select().from(contentTypes).where(eq(contentTypes.websiteId, websiteId));
        const typeId = new Map(types.map((type) => [type.slug, type.id]));
        const ink = await artwork(database, websiteId, "Harbor", "#10233f", "#d5e4ea");
        const serviceType = typeId.get("services");
        const caseType = typeId.get("case-studies");
        const teamType = typeId.get("team");
        const quoteType = typeId.get("testimonials");
        if (serviceType) {
          for (const [title, summary] of [
            ["Operating reviews", "A written look at how the company actually runs."],
            ["Decision memos", "Short advice a team can reuse without a workshop."],
            ["Founder counsel", "A regular conversation with one decision on the table."],
          ] as const) await entry(database, websiteId, serviceType, title, { summary, body: summary }, []);
        }
        if (caseType) {
          await entry(database, websiteId, caseType, "Northline supply", { summary: "A six-week operating review for a regional distributor.", client: "Northline", year: "2025", image: ink, body: "The work ended in a one-page decision, not a transformation programme." }, []);
          await entry(database, websiteId, caseType, "Atelier pause", { summary: "Helping a studio stop taking work that did not fit the bench.", client: "Private studio", year: "2024", image: ink, body: "The useful outcome was a shorter list of services." }, []);
        }
        if (teamType) {
          await entry(database, websiteId, teamType, "Asha Raman", { role: "Partner", bio: "Writes the memos and chairs the reviews.", portrait: ink }, []);
          await entry(database, websiteId, teamType, "Dev Kapoor", { role: "Partner", bio: "Sits with operators and the numbers they already have.", portrait: ink }, []);
        }
        if (quoteType) {
          await entry(database, websiteId, quoteType, "Northline", { quote: "We left with a decision, which is rarer than it should be.", role: "Managing director", organization: "Northline" }, []);
        }
        await ensurePage(database, websiteId, "Contact", "contact", [
          { key: "contact", config: { kicker: "Note", heading: "Write with the decision in the first line.", email: "hello@harbor.example", submitLabel: "Send", layout: "split", themeVariant: "light" } },
        ]);
        await fillMenus(database, websiteId, [
          ["Home", "home"],
          ["Work", "case-studies"],
          ["Contact", "contact"],
        ]);
      }

      async function artwork(database: typeof db, websiteId: string, label: string, from: string, to: string) {
        const id = crypto.randomUUID();
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="${from}"/><rect y="880" width="1600" height="320" fill="${to}"/><text x="72" y="1048" fill="${from}" font-size="54" font-family="Georgia">${label}</text></svg>`;
        const key = `${websiteId}/${id}.svg`;
        await putObject(key, Buffer.from(svg));
        await database.insert(mediaAssets).values({
          id,
          websiteId,
          storageKey: key,
          filename: `${label}.svg`,
          mimeType: "image/svg+xml",
          sizeBytes: Buffer.byteLength(svg),
          alt: label,
        });
        return id;
      }

      async function entry(database: typeof db, websiteId: string, contentTypeId: string, title: string, values: Record<string, unknown>, categoryIds: (string | undefined)[]) {
        const slug = slugify(title);
        const [row] = await database.insert(contentEntries).values({
          websiteId,
          contentTypeId,
          title,
          slug,
          status: "published",
          values,
          searchText: `${title} ${Object.values(values).filter((value) => typeof value === "string").join(" ")}`,
          publishedAt: new Date(),
        }).returning();
        for (const categoryId of categoryIds) {
          if (!categoryId) continue;
          await database.insert(entryCategories).values({ entryId: row.id, categoryId, websiteId });
        }
        return row;
      }

      async function ensurePage(database: typeof db, websiteId: string, title: string, slug: string, sections: { key: string; config: Record<string, unknown> }[]) {
        const [existing] = await database.select().from(pages).where(and(eq(pages.websiteId, websiteId), eq(pages.slug, slug))).limit(1);
        if (existing) return existing;
        const [page] = await database.insert(pages).values({
          websiteId,
          title,
          slug,
          status: "published",
          isHomepage: false,
          publishedAt: new Date(),
        }).returning();
        await database.insert(seoMetadata).values({
          websiteId,
          entityType: "page",
          entityId: page.id,
          title,
          description: "",
        });
        const definitions = await database.select().from(sectionDefinitions);
        const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
        let order = 0;
        for (const section of sections) {
          const definition = byKey.get(section.key);
          await database.insert(pageSections).values({
            websiteId,
            pageId: page.id,
            sectionDefinitionId: definition?.id,
            sectionKey: section.key,
            sortOrder: order++,
            config: section.config,
          });
        }
        return page;
      }

      async function fillMenus(database: typeof db, websiteId: string, links: [string, string][]) {
        const menus = await database.select().from(navigationMenus).where(eq(navigationMenus.websiteId, websiteId));
        const sitePages = await database.select().from(pages).where(eq(pages.websiteId, websiteId));
        const pageBySlug = new Map(sitePages.map((page) => [page.slug, page]));
        for (const menu of menus) {
          const [item] = await database.select().from(navigationItems).where(eq(navigationItems.menuId, menu.id)).limit(1);
          if (item) continue;
          let order = 0;
          for (const [label, slug] of links) {
            const page = pageBySlug.get(slug);
            await database.insert(navigationItems).values({
              websiteId,
              menuId: menu.id,
              label,
              linkType: page ? "page" : "url",
              pageId: page?.id,
              url: page ? null : `/${slug}`,
              sortOrder: order++,
              isVisible: true,
            });
          }
        }
      }
    });
    console.log("Seed complete.");
    console.log(`Admin ${adminEmail}`);
    console.log(`Editor ${editorEmail} (Modura only)`);
  } finally {
    const { closeDb } = await import("./client");
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
