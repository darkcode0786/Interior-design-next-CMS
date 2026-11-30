"use client";

import { useState } from "react";
import type { NavLink } from "@/lib/public-types";

export function MobileNav({ links }: { links: NavLink[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden">
      <button type="button" className="kicker" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "Close" : "Menu"}
      </button>
      {open ? (
        <div className="absolute left-0 right-0 top-16 z-30 border-b border-current/10 bg-[var(--color-background)] px-6 py-4">
          {links.map((link) => (
            <div key={link.id} className="py-2">
              <a href={link.href} onClick={() => setOpen(false)} className="text-lg">{link.label}</a>
              {link.children.map((child) => (
                <a key={child.id} href={child.href} onClick={() => setOpen(false)} className="block py-1 pl-3 text-sm opacity-70">{child.label}</a>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
