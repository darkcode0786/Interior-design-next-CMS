import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { rowsOf, withContext, type Db } from "@/db/client";
import { websites } from "@/db/schema";
import { sql } from "drizzle-orm";
import { redirectTo } from "./http";
import { getCurrentUser, type SessionUser } from "./session";

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  return user;
}

export async function activeWebsiteId() {
  const user = await getCurrentUser();
  if (!user) return null;
  const slug = process.env.DEFAULT_WEBSITE_SLUG || "dreamsdesign";
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin }, async (db) => {
    return db.select({ id: websites.id }).from(websites).where(eq(websites.slug, slug)).limit(1);
  });
  return rows[0]?.id ?? null;
}

export async function withPermission<T>(
  permission: string,
  fn: (db: Db, ctx: { user: SessionUser; websiteId: string }) => Promise<T>,
) {
  const user = await requireUser();
  const websiteId = await activeWebsiteId();
  if (!websiteId) redirectTo("/admin/websites", { error: "Choose a website first." });
  return withContext({
    websiteId,
    userId: user.id,
    platform: user.isPlatformAdmin,
    publicRead: false,
  }, async (db) => {
    if (!user.isPlatformAdmin) {
      const rows = await rowsOf<{ ok: boolean }>(db, sql`select has_permission(${websiteId}::uuid, ${permission}) as ok`);
      if (!rows[0]?.ok) redirectTo("/admin", { error: "You do not have permission for that action." });
    }
    return fn(db, { user, websiteId });
  });
}

export async function withPlatform<T>(fn: (db: Db, user: SessionUser) => Promise<T>) {
  const user = await requireUser();
  if (!user.isPlatformAdmin) redirectTo("/admin", { error: "Only a platform admin can do that." });
  return withContext({ userId: user.id, platform: true }, (db) => fn(db, user));
}
