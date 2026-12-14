import type { ReactNode } from "react";
import Link from "next/link";
import { Fraunces, Outfit } from "next/font/google";
import { logout } from "@/server/actions/auth";
import { previewSite } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

const sans = Outfit({ subsets: ["latin"], variable: "--admin-sans" });
const serif = Fraunces({ subsets: ["latin"], variable: "--admin-serif" });

export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Meridian", template: "%s · Meridian" }, robots: { index: false, follow: false } };

const links = [
  ["/admin", "Overview"],
  ["/admin/content/services", "Services"],
  ["/admin/content/service-areas", "Locations"],
  ["/admin/content/projects", "Projects"],
  ["/admin/styles", "Styles"],
  ["/admin/enquiries", "Enquiries"],
];

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const { user, website } = await adminContext();
  return (
    <div className={`admin ${sans.variable} ${serif.variable} min-h-screen`} style={{ fontFamily: "var(--admin-sans), sans-serif" }}>
      <div className="grid min-h-screen md:grid-cols-[250px_1fr]">
        <aside className="flex flex-col bg-[#1c1917] text-[#f4f1eb] md:sticky md:top-0 md:h-screen">
          <div className="px-4 py-5">
            <Link href="/admin" className="font-admin-serif text-2xl">{website?.name ?? "DreamsDesign"}</Link>
            <p className="mt-1 text-xs text-white/60">{user.name}</p>
          </div>
          <Separator className="bg-white/10" />
          <nav className="flex flex-1 flex-col gap-1 overflow-auto px-3 py-4">
            {links.map(([href, label]) => (
              <Button key={href} variant="ghost" size="sm" className="justify-start text-white/80 hover:bg-white/10 hover:text-white" asChild>
                <Link href={href}>{label}</Link>
              </Button>
            ))}
          </nav>
          <Separator className="bg-white/10" />
          <div className="grid gap-2 p-4">
            {website ? <form action={previewSite}><Button variant="secondary" size="sm" className="w-full border-white/20 bg-transparent text-white hover:bg-white/10" type="submit">View site</Button></form> : null}
            <form action={logout}><Button variant="secondary" size="sm" className="w-full border-white/20 bg-transparent text-white hover:bg-white/10" type="submit">Sign out</Button></form>
          </div>
        </aside>
        <div className="px-5 py-8 md:px-10">{children}</div>
      </div>
    </div>
  );
}
