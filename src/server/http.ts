import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidateTag } from "next/cache";

export const SESSION_COOKIE = "meridian_session";
export const WEBSITE_COOKIE = "meridian_website";
export const PREVIEW_COOKIE = "meridian_preview";

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function newToken() {
  return randomBytes(32).toString("hex");
}

export async function cookieJar() {
  return cookies();
}

export function redirectTo(path: string, params?: { notice?: string; error?: string }): never {
  const url = new URL(path, "http://localhost");
  if (params?.notice) url.searchParams.set("notice", params.notice);
  if (params?.error) url.searchParams.set("error", params.error);
  const query = url.searchParams.toString();
  redirect(query ? `${url.pathname}?${query}` : url.pathname);
}

export function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");
}

export function publicError(error: unknown) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  if (message.includes("row-level security") || message.includes("permission denied")) {
    return "That action is not allowed for this website.";
  }
  if (message.includes("duplicate key")) return "That slug or domain is already in use.";
  if (message.includes("foreign key") || message.includes("violates")) return "That record is still in use.";
  if (
    message.includes("mismatch")
    || message.includes("cross-website")
    || message.includes("permission required")
    || message.includes("cannot be reassigned")
    || message.includes("unsupported seo")
  ) {
    return message;
  }
  if (message.length > 220) return "The database rejected that change.";
  return message;
}

export function touchSite(websiteId: string) {
  revalidateTag(`site:${websiteId}`);
  revalidateTag("sites");
}
