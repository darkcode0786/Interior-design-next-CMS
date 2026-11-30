import { submitEnquiry } from "@/server/actions/enquiries";
import type { MediaRef, PublicEntry } from "@/lib/public-types";
import { Icon } from "./icons";
import { HomeBlocks } from "./sections";

type Area = { title: string; slug: string };
type Faq = { question: string; answer: string };
export function locationFaqs(service: string, city: string, slug: string): Faq[] {
  const name = service || "this service";
  const place = city || "your city";
  const shared = [
    { question: `Do you take ${name.toLowerCase()} work in ${place}?`, answer: `Yes. We plan and follow ${name.toLowerCase()} for homes and commercial rooms in ${place}.` },
    { question: `How do we start in ${place}?`, answer: `Send the rooms, the area, and when you want to begin. We reply with the next step and a visit or a remote briefing.` },
  ];
  const specific: Record<string, Faq[]> = {
    "interior-design": [
      { question: `What does interior design in ${place} include?`, answer: "Space planning, a material palette, 3D views of the main rooms, and drawings the site can build from." },
      { question: "Can you match a style we already like?", answer: `Yes. We start from how you live in ${place} and the style you want, then draw the rooms around that.` },
    ],
    "technical-project": [
      { question: `What drawings do you issue for ${place}?`, answer: "Plans, elevations, ceiling and floor layouts, services positions, and joinery details." },
      { question: "Can a local contractor use the set?", answer: `Yes. The pack is written so a team in ${place} can price and build it.` },
    ],
    renovation: [
      { question: `Do you manage the renovation in ${place}?`, answer: "The work is priced against the drawings, then followed through finishes, joinery, and handover." },
      { question: "How long does a home take?", answer: `It depends on the rooms. After the first visit in ${place} we give a sequence before work starts.` },
    ],
    "author-supervision": [
      { question: `How often do you visit the site in ${place}?`, answer: "Visits are set to the stage of the work, from sample approval through the snag list." },
      { question: "What do you check?", answer: "That the built room matches the approved drawings, samples, and details." },
    ],
  };
  return [...shared, ...(specific[slug] ?? specific["interior-design"])];
}

const INCLUDED: Record<string, { title: string; text: string }[]> = {
  "interior-design": [
    { title: "Space planning", text: "Rooms, circulation, and furniture laid out for how the home is used." },
    { title: "Style and materials", text: "A palette, finishes, and joinery chosen before work starts." },
    { title: "3D views", text: "The main rooms shown so the design can be approved." },
    { title: "Drawings", text: "Plans, elevations, and details the site team can build from." },
    { title: "Lighting and joinery", text: "Ceiling, lights, and built-in furniture drawn together." },
    { title: "Site reviews", text: "The finished rooms checked against the approved design." },
  ],
  "technical-project": [
    { title: "Plans and elevations", text: "Every wall, opening, and level needed for the renovation." },
    { title: "Floor and ceiling", text: "Finishes, levels, and ceiling details set out on drawings." },
    { title: "Services layouts", text: "Electrical, plumbing, and lighting positions marked for the site." },
    { title: "Joinery details", text: "Wardrobes, kitchens, and panelling drawn to make." },
    { title: "Quantities", text: "A material list the contractor can price." },
    { title: "Issue set", text: "A coordinated pack for the team on site." },
  ],
  renovation: [
    { title: "Scope", text: "The work is listed and priced against the approved drawings." },
    { title: "Sequence", text: "Demolition, services, finishes, and joinery in a clear order." },
    { title: "Finishes", text: "Floors, walls, and paint applied to the specified samples." },
    { title: "Joinery and metal", text: "Built-in furniture and metalwork made to the drawings." },
    { title: "Site checks", text: "The room is reviewed while the work is underway." },
    { title: "Handover", text: "Snags are closed and the room is handed over." },
  ],
  "author-supervision": [
    { title: "Drawing compliance", text: "The site is checked against the approved set." },
    { title: "Visits", text: "Regular visits through the renovation." },
    { title: "Samples", text: "Finishes are approved before they are ordered." },
    { title: "Contractor questions", text: "Site queries are answered from the drawings." },
    { title: "Snag list", text: "Items that do not match the design are listed and closed." },
    { title: "Sign-off", text: "The completed rooms are reviewed before handover." },
  ],
};

const MARKS = ["pencil", "layers", "home", "check", "pin", "mail"];

function imageOf(entry: PublicEntry, media: Record<string, MediaRef>, field: string) {
  const id = String(entry.values[field] ?? entry.values.image ?? entry.values.cover ?? "");
  return media[id];
}

export function ServiceDetail({
  title,
  slug,
  summary,
  cover,
  rating,
  reviewCount,
  faqs,
  areas,
  services,
  media,
  imageField,
  notice,
  error,
  returnTo,
  shared = null,
}: {
  title: string;
  slug: string;
  summary: string;
  cover?: MediaRef;
  rating: string;
  reviewCount: string;
  faqs: Faq[];
  areas: Area[];
  services: PublicEntry[];
  media: Record<string, MediaRef>;
  imageField: string;
  notice?: string;
  error?: string;
  returnTo: string;
  shared?: { sections: { key: string; config: Record<string, unknown> }[]; entries: PublicEntry[]; media: Record<string, MediaRef> } | null;
}) {
  const included = INCLUDED[slug] ?? INCLUDED["interior-design"];
  return (
    <div className="service-page">
      {cover ? <img src={cover.url} alt={cover.alt} className="h-[52svh] w-full object-cover" /> : null}
      <div className="section">
        <div className="site-container grid items-start gap-12 lg:grid-cols-[1.4fr_.8fr]">
          <div>
            <h1 className="service-title max-w-3xl">{title}</h1>
            {rating ? <p className="mt-4 text-sm font-semibold">Rated {rating} / 5{reviewCount ? ` from ${reviewCount} reviews` : ""}</p> : null}
            {summary ? <p className="mt-6 max-w-2xl text-lg leading-relaxed">{summary}</p> : null}
            {notice ? <p className="mt-4 text-sm">{notice}</p> : null}
            {error ? <p className="mt-4 text-sm">{error}</p> : null}
          </div>
          <aside className="border border-current/15 bg-[var(--color-background)] p-6 shadow-sm lg:sticky lg:top-24">
            <h2 className="service-title text-3xl">Enquire</h2>
            <p className="mt-2 text-sm opacity-70">Tell us the city and the rooms. The studio will reply by email.</p>
            <form action={submitEnquiry} className="mt-5 grid gap-3">
              <input type="hidden" name="return_to" value={returnTo} />
              <input className="field" name="name" required placeholder="Name" aria-label="Name" />
              <input className="field" type="email" name="email" required placeholder="Email" aria-label="Email" />
              <input className="field" name="phone" placeholder="Phone" aria-label="Phone" />
              <textarea className="field min-h-28" name="message" required placeholder="The rooms, the city, and when you want to start" aria-label="Message" />
              <input className="hidden" tabIndex={-1} autoComplete="off" name="company_website" aria-hidden="true" />
              <button className="btn" type="submit">Send enquiry</button>
            </form>
          </aside>
        </div>
      </div>
      <section className="section border-t border-current/10">
        <div className="site-container">
          <h2 className="service-title">What this service includes</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {included.map((item, index) => (
              <li key={item.title} className="border border-current/10 p-5">
                <Icon name={MARKS[index % MARKS.length]} />
                <h3 className="service-title mt-4 text-2xl">{item.title}</h3>
                <p className="mt-2 text-sm opacity-75">{item.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <HomeBlocks shared={shared} />
      {areas.length ? (
        <section className="section border-t border-current/10">
          <div className="site-container">
            <h2 className="service-title">Available in these cities</h2>
            <ul className="mt-8 flex flex-wrap gap-2">
              {areas.map((area) => (
                <li key={area.slug}><a className="inline-block border border-current/15 px-4 py-2 text-sm font-semibold" href={`/service-areas/${area.slug}`}>{area.title}</a></li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
      {faqs.length ? (
        <section className="section border-t border-current/10">
          <div className="site-container max-w-3xl">
            <h2 className="service-title">Questions</h2>
            {faqs.map((faq) => (
              <details key={faq.question} className="border-t border-current/15 py-4">
                <summary className="cursor-pointer font-heading text-2xl font-semibold">{faq.question}</summary>
                <p className="mt-3 opacity-75">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
      ) : null}
      {services.length ? (
        <section className="section border-t border-current/10">
          <div className="site-container">
            <h2 className="service-title">All services</h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => {
                const image = imageOf(service, media, imageField);
                return (
                  <a key={service.id} href={`/services/${service.slug}`} className="block">
                    <div className="zoom-frame aspect-[4/5] overflow-hidden bg-[var(--color-secondary)]">
                      {image ? <img src={image.url} alt={image.alt} className="h-full w-full object-cover" /> : null}
                    </div>
                    <h3 className="service-title mt-4 text-2xl">{service.title}</h3>
                  </a>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
