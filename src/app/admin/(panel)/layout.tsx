import type { ReactNode } from "react";
import Link from "next/link";
import { Fraunces, Outfit } from "next/font/google";
import { logout } from "@/server/actions/auth";
import { previewSite } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

const sans = Outfit({ subsets: ["latin"], variable: "--admin-sans" });
const serif = Fraunces({ subsets: ["latin"], variable: "--admin-serif" });

export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Meridian", template: "%s · Meridian" }, robots: { index: false, follow: false } };

const links = [
  ["/admin", "Overview"],
  ["/admin/websites", "Site"],
  ["/admin/pages", "Pages"],
  ["/admin/content-types", "Content types"],
  ["/admin/categories", "Categories"],
  ["/admin/navigation", "Navigation"],
  ["/admin/theme", "Theme"],
  ["/admin/media", "Media"],
  ["/admin/seo", "SEO"],
  ["/admin/enquiries", "Enquiries"],
  ["/admin/customers", "Customers"],
  ["/admin/members", "Members"],
  ["/admin/activity", "Activity"],
];

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const { user, website, contentTypes } = await adminContext();
  return (
    <div className={`${sans.variable} ${serif.variable} min-h-screen bg-[#f4f1eb] text-[#1c1917]`} style={{ fontFamily: "var(--admin-sans), sans-serif" }}>
      <div className="grid min-h-screen md:grid-cols-[250px_1fr]">
        <aside className="flex flex-col bg-[#1c1917] text-[#f4f1eb] md:sticky md:top-0 md:h-screen">
          <div className="border-b border-white/10 px-4 py-5">
            <Link href="/admin" className="font-serif text-2xl" style={{ fontFamily: "var(--admin-serif), serif" }}>{website?.name ?? "DreamsDesign"}</Link>
            <p className="mt-1 text-xs text-white/60">{user.name}</p>
          </div>
          <nav className="flex-1 overflow-auto px-3 py-4 text-sm">
            {links.map(([href, label]) => <Link key={href} href={href} className="block rounded px-2 py-2 text-white/80 hover:bg-white/10 hover:text-white">{label}</Link>)}
            {contentTypes.map((type) => <Link key={type.id} href={`/admin/content/${type.slug}`} className="block rounded px-2 py-2 pl-5 text-white/60 hover:bg-white/10 hover:text-white">{type.name}</Link>)}
          </nav>
          <div className="grid gap-2 border-t border-white/10 p-4">
            {website ? <form action={previewSite}><button className="text-xs uppercase tracking-[0.14em] text-white/70" type="submit">View site</button></form> : null}
            <form action={logout}><button className="text-xs uppercase tracking-[0.14em] text-white/70" type="submit">Sign out</button></form>
          </div>
        </aside>
        <div className="px-5 py-8 md:px-10">{children}</div>
      </div>
    </div>
  );
}
