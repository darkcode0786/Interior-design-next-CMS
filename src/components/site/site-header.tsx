"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { NavLink, PublicSite } from "@/lib/public-types";
import { MobileNav } from "./mobile-nav";

function Nav({ links }: { links: NavLink[] }) {
  return (
    <ul className="hidden items-center gap-6 md:flex">
      {links.map((link) => (
        <li key={link.id} className={link.children.length ? "nav-parent relative" : ""}>
          <a href={link.href} className="text-xs font-semibold uppercase tracking-[0.16em]">{link.label}</a>
          {link.children.length ? (
            <div className="nav-drop absolute left-0 top-full z-30 min-w-48 border border-current/10 bg-[var(--color-background)] p-3 text-[var(--color-text)] shadow-sm">
              {link.children.map((child) => (
                <a key={child.id} href={child.href} className="block py-2 text-sm">{child.label}</a>
              ))}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function SiteHeader({ site }: { site: PublicSite }) {
  const home = usePathname() === "/";
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`site-header ${home ? "is-home" : ""} ${home && solid ? "is-solid" : ""}`}>
      <div className="site-container flex h-16 items-center justify-between gap-6">
        <a href="/" className="font-heading text-2xl tracking-tight">{site.logoUrl ? <img src={site.logoUrl} alt={site.name} className="h-8" /> : site.name}</a>
        <Nav links={site.header} />
        <MobileNav links={site.mobile.length ? site.mobile : site.header} />
      </div>
    </header>
  );
}
