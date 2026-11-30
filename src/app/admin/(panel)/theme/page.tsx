import { and, eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { websiteThemes } from "@/db/schema";
import { Banner, Title } from "@/components/admin/banner";
import { BUTTON_OPTIONS, FONT_OPTIONS, RADIUS_OPTIONS, SCALE_OPTIONS, SPACING_OPTIONS, WIDTH_OPTIONS, normalizeTheme } from "@/lib/theme";
import { publishTheme, saveTheme } from "@/server/actions/manage";
import { adminContext } from "@/server/admin-data";

export const metadata = { title: "Theme" };

export default async function ThemePage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const { user, website } = await adminContext();
  if (!website) return <Title title="Theme" text="Choose a website first." />;
  const rows = await withContext({ userId: user.id, platform: user.isPlatformAdmin, websiteId: website.id }, async (db) => {
    return db.select().from(websiteThemes).where(eq(websiteThemes.websiteId, website.id));
  });
  const draft = normalizeTheme(rows.find((row) => row.status === "draft")?.tokens ?? rows.find((row) => row.status === "published")?.tokens);
  const colors = ["primary", "secondary", "background", "text", "accent"] as const;
  return (
    <>
      <Banner notice={query.notice} error={query.error} />
      <Title title="Theme" text="Tokens are mapped to an allowlist before they reach the page. A preset such as Modura is a starting point for one website, not the product’s design." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <form action={saveTheme} className="admin-card grid gap-3 p-5">
          {colors.map((name) => (
            <label key={name} className="admin-label capitalize">{name}
              <input className="admin-input" type="color" name={name} defaultValue={draft.colors[name]} />
            </label>
          ))}
          <label className="admin-label">Heading font<select className="admin-select" name="headingFont" defaultValue={draft.fonts.heading}>{FONT_OPTIONS.map((font) => <option key={font}>{font}</option>)}</select></label>
          <label className="admin-label">Body font<select className="admin-select" name="bodyFont" defaultValue={draft.fonts.body}>{FONT_OPTIONS.map((font) => <option key={font}>{font}</option>)}</select></label>
          <label className="admin-label">Radius<select className="admin-select" name="radius" defaultValue={draft.radius}>{RADIUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="admin-label">Buttons<select className="admin-select" name="buttonStyle" defaultValue={draft.buttonStyle}>{BUTTON_OPTIONS.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="admin-label">Container<select className="admin-select" name="containerWidth" defaultValue={draft.containerWidth}>{WIDTH_OPTIONS.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="admin-label">Section spacing<select className="admin-select" name="sectionSpacing" defaultValue={draft.sectionSpacing}>{SPACING_OPTIONS.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="admin-label">Type scale<select className="admin-select" name="typeScale" defaultValue={draft.typeScale}>{SCALE_OPTIONS.map((item) => <option key={item}>{item}</option>)}</select></label>
          <button className="admin-button" type="submit">Save draft</button>
        </form>
        <div>
          <iframe title="Theme preview" src="/admin/preview/theme" className="h-[720px] w-full border border-[#e7e0d6] bg-white" />
          <form action={publishTheme} className="mt-3"><button className="admin-button" type="submit">Publish theme</button></form>
        </div>
      </div>
    </>
  );
}
