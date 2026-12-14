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
import { sendMail } from "../mail";

let dummyHash: string | null = null;
const otpCodes = new Map<string, { hash: string; expires: number }>();

async function accountFor(email: string) {
  const inbox = process.env.MAIL_EMAIL?.trim().toLowerCase() ?? "";
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? "";
  const candidates = email === inbox && admin && admin !== email ? [email, admin] : [email];
  for (const candidate of candidates) {
    const rows = await withContext({}, async (db) => rowsOf<{ id: string; is_platform_admin: boolean }>(db, sql`select id, is_platform_admin from login_lookup(${candidate})`));
    if (rows[0]?.is_platform_admin) return rows[0];
  }
  return null;
}

export async function requestLoginCode(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().split("?")[0];
  if (!email.includes("@")) redirectTo("/admin/login", { error: "Enter the Gmail address for this account." });
  const user = await accountFor(email);
  if (!user) redirectTo("/admin/login", { error: "That account was not recognised." });
  if (!process.env.MAIL_EMAIL || !process.env.MAIL_APP_PASSWORD) {
    redirectTo("/admin/login", { error: "Set MAIL_EMAIL and MAIL_APP_PASSWORD before sending a code." });
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  otpCodes.set(email, { hash: sha256(code), expires: Date.now() + 10 * 60 * 1000 });
  try {
    await sendMail(email, "Your DreamsDesign sign-in code", `Your sign-in code is ${code}. It expires in 10 minutes.`);
  } catch {
    otpCodes.delete(email);
    redirectTo("/admin/login", { error: "The code could not be sent. Check the Gmail address and app password." });
  }
  redirectTo(`/admin/login?email=${encodeURIComponent(email)}`, { notice: "A sign-in code was sent to that Gmail address." });
}

export async function verifyLoginCode(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().split("?")[0];
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  const pending = otpCodes.get(email);
  if (!pending || pending.expires < Date.now() || pending.hash !== sha256(code)) {
    redirectTo(`/admin/login?email=${encodeURIComponent(email)}`, { error: "That code is not valid. Request a new one." });
  }
  otpCodes.delete(email);
  const user = await accountFor(email);
  if (!user) redirectTo("/admin/login", { error: "That account was not recognised." });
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

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().split("?")[0];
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
  if (!user || !user.is_platform_admin || !match) redirectTo("/admin/login", { error: "Those details were not recognised." });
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
