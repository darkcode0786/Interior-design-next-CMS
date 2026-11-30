import type { ReactNode } from "react";
import type { PublicSite } from "@/lib/public-types";
import { fontStylesheet, normalizeTheme, themeToStyle } from "@/lib/theme";
import { SiteHeader } from "./site-header";
import { Icon } from "./icons";

export function SiteFrame({ site, children }: { site: PublicSite; children: ReactNode }) {
  const theme = normalizeTheme(site.theme);
  return (
    <div className="site" data-button={theme.buttonStyle} style={themeToStyle(theme)}>
      <link rel="stylesheet" href={fontStylesheet(theme)} />
      <SiteHeader site={site} />
      <main>{children}</main>
      <footer className="band-dark">
        <div className="site-container grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="font-heading text-4xl">{site.name}</p>
            <p className="mt-3 max-w-xs text-sm leading-relaxed opacity-75">{site.seo.description || "Residential and commercial interiors, from the first drawing through to the finished room."}</p>
          </div>
          <div>
            <p className="kicker">Services</p>
            <ul className="mt-4 grid gap-2 text-sm">
              {site.services.map((service) => (
                <li key={service.href}><a className="hover:opacity-60" href={service.href}>{service.title}</a></li>
              ))}
            </ul>
          </div>
          <div>
            <p className="kicker">Contact</p>
            <ul className="mt-4 grid gap-3 text-sm">
              {site.contact.email ? <li><a className="flex items-center gap-3 hover:opacity-60" href={`mailto:${site.contact.email}`}><Icon name="mail" />{site.contact.email}</a></li> : null}
              {site.contact.phone ? <li><a className="flex items-center gap-3 hover:opacity-60" href={`tel:${site.contact.phone.replace(/\s/g, "")}`}><Icon name="phone" />{site.contact.phone}</a></li> : null}
            </ul>
          </div>
          <div>
            <p className="kicker">Social</p>
            <ul className="mt-4 grid gap-3 text-sm">
              {site.social.map((link) => (
                <li key={link.href}><a className="flex items-center gap-3 hover:opacity-60" href={link.href}><Icon name={link.label.toLowerCase()} />{link.label}</a></li>
              ))}
            </ul>
          </div>
        </div>
        <p className="footer-stroke" aria-hidden="true">DreamsDesign</p>
      </footer>
    </div>
  );
}
