"use server";

import { sql } from "drizzle-orm";
import { rowsOf, withContext } from "@/db/client";
import { enquiries } from "@/db/schema";
import { safeHref } from "@/lib/safe-url";
import { mailAccount, sendMail } from "../mail";
import { isNextRedirect, publicError, redirectTo, touchSite } from "../http";
import { getPublicSite } from "../public";

export async function submitEnquiry(formData: FormData) {
  const returnTo = safeHref(formData.get("return_to")) || "/";
  if (String(formData.get("company_website") ?? "").trim()) redirectTo(returnTo, { notice: "Received." });
  const site = await getPublicSite();
  if (!site) redirectTo("/", { error: "This site is not available." });
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 180);
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 40);
  const message = String(formData.get("message") ?? "").trim().slice(0, 5000);
  if (!name || !email.includes("@") || message.length < 2) {
    redirectTo(returnTo, { error: "Add a name, email, and message." });
  }
  try {
    await withContext({ publicRead: true, websiteId: site.id }, async (db) => {
      const counts = await rowsOf<{ public_enquiry_count: number }>(
        db,
        sql`select public_enquiry_count(${site.id}::uuid, ${email})`,
      );
      if ((counts[0]?.public_enquiry_count ?? 0) >= 5) throw new Error("Please wait a while before sending another note.");
      await db.insert(enquiries).values({
        websiteId: site.id,
        name,
        email,
        phone,
        message,
        sourcePath: returnTo,
        status: "new",
      });
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    redirectTo(returnTo, { error: publicError(error) });
  }
  touchSite(site.id);
  const inbox = mailAccount();
  if (inbox) {
    try {
      await sendMail(
        inbox.user,
        `Enquiry from ${name}`,
        `${name}\n${email}\n${phone || "No phone"}\n${returnTo}\n\n${message}`,
      );
    } catch {
      redirectTo(returnTo, { error: "The note was saved, but it could not be emailed. Check MAIL_EMAIL and MAIL_APP_PASSWORD." });
    }
  }
  redirectTo(returnTo, { notice: "Received. The studio will reply by email." });
}
