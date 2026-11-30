"use server";

import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { rowsOf, withContext } from "@/db/client";
import { websites } from "@/db/schema";
import { isUuid } from "@/lib/safe-url";
import { asc } from "drizzle-orm";
import { newToken, PREVIEW_COOKIE, redirectTo, SESSION_COOKIE, sha256, WEBSITE_COOKIE } from "../http";
import { getCurrentUser } from "../session";
import { cookies } from "next/headers";

let dummyHash: string | null = null;

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const rows = await withContext({}, async (db) => {
    await db.execute(sql`select purge_sessions()`);
    return rowsOf<{ id: string; email: string; name: string; password_hash: string; is_platform_admin: boolean }>(
      db,
      sql`select * from login_lookup(${email})`,
    );
  });
  const user = rows[0];
  dummyHash ??= await bcrypt.hash("not-the-password", 10);
  const match = await bcrypt.compare(password, user?.password_hash || dummyHash);
  if (!user || !match) redirectTo("/admin/login", { error: "Those details were not recognised." });
  const token = newToken();
  await withContext({}, async (db) => {
    await db.execute(sql`select start_session(${user.id}::uuid, ${sha256(token)}, now() + interval '14 days')`);
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 14 });
  const accessible = await withContext({ userId: user.id, platform: user.is_platform_admin }, async (db) => {
    return db.select().from(websites).orderBy(asc(websites.name));
  });
  if (accessible[0]) jar.set(WEBSITE_COOKIE, accessible[0].id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  redirectTo("/admin");
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await withContext({}, async (db) => {
      await db.execute(sql`select end_session(${sha256(token)})`);
    });
  }
  jar.delete(SESSION_COOKIE);
  redirectTo("/admin/login");
}

export async function switchWebsite(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirectTo("/admin/login");
  const websiteId = String(formData.get("websiteId") ?? "");
  if (!isUuid(websiteId)) redirectTo("/admin/websites", { error: "Choose a website." });
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId }, async (db) => {
    return db.select().from(websites).where(sql`${websites.id} = ${websiteId}`);
  });
  if (!rows[0]) redirectTo("/admin/websites", { error: "You cannot open that website." });
  const jar = await cookies();
  jar.set(WEBSITE_COOKIE, rows[0].id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  jar.set(PREVIEW_COOKIE, rows[0].slug, { httpOnly: false, sameSite: "lax", path: "/", maxAge: 60 * 60 * 8 });
  redirectTo("/admin", { notice: `Now editing ${rows[0].name}.` });
}
