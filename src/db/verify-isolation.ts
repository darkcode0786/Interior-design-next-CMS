import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

async function main() {
  const { sql, eq } = await import("drizzle-orm");
  const { closeDb, rowsOf, withContext, withOwner } = await import("./client");
  const { contentEntries, pages, websites, users } = await import("./schema");
  try {
    const ids = await withOwner({}, async (db) => {
      const sites = await db.select().from(websites);
      const modura = sites.find((site) => site.slug === "modura-atelier");
      const harbor = sites.find((site) => site.slug === "harbor-and-co");
      const [editor] = await db.select().from(users).where(eq(users.email, (process.env.EDITOR_EMAIL || "editor@cms.local").toLowerCase())).limit(1);
      if (!modura || !harbor || !editor) throw new Error("Seed the demo websites before isolation checks.");
      const columns = await rowsOf<{ column_name: string }>(db, sql`
        select column_name from information_schema.columns
        where table_name = 'content_entries' and column_name in ('summary', 'quote', 'finish')
      `);
      if (columns.length) throw new Error("Custom fields were stored as real columns.");
      return { modura: modura.id, harbor: harbor.id, editor: editor.id };
    });

    const leaked = await withContext({ websiteId: ids.modura, userId: ids.editor, platform: false }, async (db) => {
      return db.select().from(pages).where(eq(pages.websiteId, ids.harbor));
    });
    if (leaked.length) throw new Error("Editor of Modura could read Harbor pages.");

    let blocked = false;
    try {
      await withContext({ websiteId: ids.modura, userId: ids.editor, platform: false }, async (db) => {
        await db.insert(pages).values({ websiteId: ids.harbor, title: "Leak", slug: "leak-check", status: "draft" });
      });
    } catch {
      blocked = true;
    }
    if (!blocked) throw new Error("Cross-website insert was allowed.");

    const own = await withContext({ websiteId: ids.modura, userId: ids.editor, platform: false, publicRead: true }, async (db) => {
      return db.select().from(contentEntries).where(eq(contentEntries.websiteId, ids.modura));
    });
    if (!own.length) throw new Error("Published Modura entries were hidden from the public read path.");
    console.log("Tenant isolation checks passed.");
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
