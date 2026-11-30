# Meridian CMS

Meridian is one industry-neutral CMS. It manages many websites from one admin and one database. Interior Design & Aluminium Works is the first demo configuration, not the product.

A second seeded site, Harbor & Co, is a professional-services website on the same renderer. If Harbor and Modura Atelier can both be published without a code change, the engine is doing its job.

## What this is

- One Next.js application.
- One admin.
- One Postgres database on Neon in production, or local Postgres 16 for development.
- Websites, business types, content types, fields, pages, sections, themes, menus, SEO, and media are data.
- React section components are an allowlist. The database chooses which component to render and which values to pass. It never supplies HTML or JavaScript to execute.

## What this is not

- Not a hardcoded interior-design or aluminium website.
- Not a separate codebase or admin per industry.
- Not Supabase. Auth, storage, and row security are implemented on Postgres.
- Not a page builder that stores arbitrary markup.

## Request path

1. The host header selects a published website. `localhost` uses the preview cookie, then a website whose domain is `localhost`, then `DEFAULT_WEBSITE_SLUG`.
2. The published theme tokens are normalized against an allowlist and written as CSS variables.
3. The path is a page slug, a content-type listing, or a content entry. A one-segment page wins over a listing with the same slug. Entry URLs are two segments, so `/projects` can be a designed page and `/projects/courtyard-house` an entry.
4. Sections are drawn from a registry keyed by `section_definitions.key`. An unknown key is omitted on the public site and explained in preview.
5. Related entries are loaded for that website only. Drafts stay hidden when `app.public_read` is on.
6. Metadata is generated on the server from `seo_metadata`. The sitemap lists published, indexable URLs only.

Admin requests do not use the public cache. Mutations call `revalidateTag` for `site:{websiteId}` and `sites`.

## Neon, not Supabase

Neon is the production Postgres host. The app uses `node-postgres` (`pg`) and Drizzle, not `@neondatabase/serverless`.

The HTTP Neon driver cannot run `BEGIN` plus `SET LOCAL ROLE` on one connection. Tenant isolation depends on that. Use the Neon connection string in `DATABASE_URL`. SSL is enabled for any host that is not localhost.

Neon does not store files. Media bytes live under `storage/media/{websiteId}/` and are served by `/media/file/...`. Swap `src/lib/storage.ts` for S3-compatible storage without changing content rows. The `media_assets` table stores the key, mime type, alt text, and dimensions.

Authentication is an httpOnly `meridian_session` cookie. The database stores a SHA-256 hash, not the cookie. Passwords are bcrypt hashes. Login, session, and membership checks are `SECURITY DEFINER` functions because `meridian_app` cannot read `users` or `sessions`.

## Tenant isolation

The connection user owns the tables, so it bypasses row-level security. Every request transaction does this:

```sql
begin;
set local role meridian_app;
select set_config('app.website_id', ..., true);
select set_config('app.user_id', ..., true);
select set_config('app.public_read', ..., true);
select set_config('app.platform', ..., true);
select set_config('app.maintenance', 'off', true);
```

`withContext` checks that `current_user` is `meridian_app`. `withOwner` is seed and migration only. It refuses to run when `NEXT_RUNTIME` is set, skips `SET ROLE`, and turns maintenance on so permission checks pass during seeding.

RLS is enabled and not forced. Forcing it would put the table owner under the same policies, and the security-definer helpers would recurse. Policies are `TO meridian_app`.

`app.public_read = on` returns published websites, published pages, visible sections, published entries, and public menus. Drafts stay invisible. The platform flag does not widen the public site.

`has_permission()` is security definer. It returns true for maintenance, a platform admin, or a role permission on the current website. Membership is not re-checked with a policy subquery.

Publish triggers require `pages.manage`, `content.manage`, or `websites.update` through `TG_ARGV`. Trigger functions cannot take SQL arguments.

Integrity triggers reject a changed `website_id` and reject a child row whose parent belongs to another website.

Redirects must happen after `withContext` returns. A redirect thrown inside the transaction rolls the write back. Server actions use `attempt()` for that reason.

## Permissions

Global roles, seeded with `website_id` null:

| Role | Can |
| --- | --- |
| owner | Everything for that website, including members |
| editor | Pages, content, navigation, theme, media, SEO, enquiries, customers |
| viewer | Read the admin for that website |

Permission keys: `site.read`, `websites.update`, `members.manage`, `pages.manage`, `content.manage`, `navigation.manage`, `theme.manage`, `media.manage`, `seo.manage`, `enquiries.manage`, `customers.manage`.

`role_permissions` writes are denied to `meridian_app`. A compromised editor cannot grant themselves a new permission.

## Schema

Every website-owned row has `website_id`. JSONB is used for theme tokens, section config, field values, display settings, and structured data. Relationships, membership, categories, menus, and SEO rows stay relational.

| Table | Holds |
| --- | --- |
| `websites` | Name, slug, domain, business type, logo, favicon, status |
| `business_types` | Preset sections, content types, categories, default theme |
| `theme_presets` | Named token sets. Modura and Ledger ship as system presets |
| `website_themes` | Draft and published tokens. Unique per website and status |
| `section_definitions` | Allowlisted section key, description, and form schema |
| `pages` | Title, slug, homepage flag, status |
| `page_sections` | Ordered section instances and JSON config |
| `content_types` | Name, slug, icon, features, listing and SEO flags |
| `content_fields` | Field definitions. Repeater children use `parent_field_id` |
| `content_entries` | Title, slug, status, JSONB `values`, generated search text |
| `content_relationships` | Entry-to-entry links for relationship fields |
| `categories` | Optional parent and optional content type |
| `entry_categories` | Join table |
| `navigation_menus` | Header, footer, mobile, or custom |
| `navigation_items` | One-level dropdowns. Page, category, entry, or URL |
| `seo_metadata` | One SEO row per website, page, or entry |
| `media_assets` | File metadata. Bytes are outside Postgres |
| `media_usages` | Where a file is referenced |
| `users` | Accounts. Revoked from `meridian_app` |
| `sessions` | Hashed cookies. Revoked from `meridian_app` |
| `roles`, `permissions`, `role_permissions` | Authorization |
| `website_members` | Which user has which role on which website |
| `enquiries` | Contact-form messages. Public insert is rate limited |
| `customers` | Simple records, optionally created from an enquiry |
| `activity_logs` | Structural changes. Not a full revision history yet |

Adding a custom field inserts a `content_fields` row. It does not add a column. Values are validated in the server action and stored in `content_entries.values`. Searchable text is copied into `search_text`, with a GIN index on the JSON and a `tsvector` index on the search text. Those indexes are created in `db/security.sql`, not by Drizzle.

Named validation patterns are `slug` and `alphanumeric`. Arbitrary regular expressions are not accepted, to avoid ReDoS.

## Content fields

Supported types: text, textarea, rich text, number, decimal, boolean, date, datetime, email, phone, URL, image, images, file, select, multiselect, checkbox, radio, relationship, repeater, group.

Each definition has a label, unique key, description, placeholder, required flag, default, validation, order, conditional visibility, and searchable flag. Group and repeater children are further `content_fields` rows, one level deep.

Rich text is a small escaped Markdown subset. The only `dangerouslySetInnerHTML` call renders that escaped output. Video URLs must be YouTube or Vimeo. Links must be relative or `http`/`https`. Uploads are JPEG, PNG, GIF, WebP, or PDF, checked by magic bytes, maximum 8 MB. SVG uploads are refused.

## Sections

The catalog in `src/lib/section-catalog.ts` is the source of truth. `Sync catalog` upserts it into `section_definitions`. The page builder generates forms from that schema.

Shipped keys: hero, about, services, products, projects, gallery, testimonials, statistics, process, features, team, materials, faq, contact, cta, text-image, logo-cloud, video, custom-content.

A hero can carry heading, subtitle, description, background image, video, two calls to action, layout, alignment, and theme variant. Those are config keys, not new components.

## Themes

Tokens: primary, secondary, background, text, accent, heading font, body font, radius (`none`, `soft`, `round`), button style (`solid`, `outline`, `pill`), container width (`960`, `1120`, `1280`, `1440`), section spacing (`64`, `80`, `104`, `128`), type scale (`compact`, `comfortable`, `editorial`).

`normalizeTheme` drops anything outside the allowlist. Colors must be `#rrggbb`. Fonts load from an allowlisted Google stylesheet because `next/font` is fixed at build time and a theme is data.

Save writes the draft row. Publish copies it to the published row. The public site reads published tokens. The admin preview iframe reads the draft.

Modura is the demo interior preset. Ledger is the demo services preset. Neither is the admin chrome. The admin uses Outfit and Fraunces on a stone background so it does not inherit a tenant theme.

## Business types

A business type is applied when a website is created, and again through “apply missing defaults.” Changing the type later does not delete content. Defaults only fill what is absent: theme, content types, categories, menus, and a homepage.

Industry copy lives in `src/lib/business-presets.ts`. The renderer does not import it.

Seeded presets: interior design and aluminium, construction and architecture, furniture manufacturing, wooden work, aluminium fabrication, professional services, beauty and personal care, manufacturing, and a generic services preset.

## Demo data

| Site | Slug | Domain | Preset | Theme |
| --- | --- | --- | --- | --- |
| Modura Atelier | `modura-atelier` | `localhost` | Interior Design & Aluminium Works | Modura |
| Harbor & Co | `harbor-and-co` | `harbor.local` | Professional services | Ledger |

Modura categories: Wooden Panels, PVC Panels, Wallpaper, Custom Furniture, Aluminium Gates, Aluminium Railings, Aluminium Windows, Aluminium Doors.

Sample pages, entries, menus, and SVG marks are inserted by `src/db/seed.ts` when the site has no entries. The seed script writes those SVGs. The upload endpoint still refuses SVG.

The platform admin belongs to both sites. The editor belongs to Modura only, which is what `npm run db:verify` checks.

## Local setup

```bash
docker compose up -d
copy .env.example .env.local
npm install
npm run db:setup
npm run dev
```

`db:setup` pushes the Drizzle schema, applies `db/security.sql`, seeds, and runs isolation checks.

Open `http://localhost:3000` for Modura. Sign in at `http://localhost:3000/admin/login`. Credentials come from `.env.local` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `EDITOR_EMAIL`, `EDITOR_PASSWORD`). Change them before any shared deployment.

To see Harbor on localhost, use the website switcher and “View site.” That sets `meridian_preview` to the website slug. The cookie is ignored when the host matches a real domain.

## Neon setup

1. Create a Neon project and copy the pooled connection string into `DATABASE_URL`.
2. Run `npm run db:setup` against that URL.
3. Put the app on a host that can reach Neon. Point each website’s domain at that host.
4. Replace `src/lib/storage.ts` before expecting uploads to survive a stateless deploy.

## File map

| Path | Role |
| --- | --- |
| `src/db/schema.ts` | Tables |
| `db/security.sql` | Role, RLS, triggers, indexes, auth functions |
| `src/db/client.ts` | Pool, `withContext`, `withOwner` |
| `src/db/seed.ts` | Catalog, presets, two demo sites |
| `src/db/verify-isolation.ts` | Cross-tenant read, cross-tenant write, no per-field columns |
| `src/lib/section-catalog.ts` | Section allowlist |
| `src/lib/business-presets.ts` | Industry presets |
| `src/lib/fields.ts` | Field validation and form parsing |
| `src/lib/theme.ts` | Token allowlist |
| `src/server/public.ts` | Host resolution, cached public reads |
| `src/server/actions/manage.ts` | Authorized mutations |
| `src/components/site/sections.tsx` | Section registry |
| `src/app/(site)` | Public routes |
| `src/app/admin` | Admin routes |

## How to extend it

**New business.** Add a preset object and re-seed, or create the business type in the admin. Do not add a React branch for that industry.

**New section.** Add a component, register it in `sections.tsx`, add its schema to `SECTION_CATALOG`, then sync the catalog. A database row alone will not render.

**New field type.** Add it to `FIELD_TYPES`, teach `validateValues` and `DynamicFormFields`, and teach the public entry renderer how to print it. No migration.

**New theme control.** Add the token to the allowlist, the draft form, and `themeToStyle`. Reject raw CSS.

**New permission.** Insert the key in the seed, grant it to a role, and check it in the action and the RLS policy. Both layers are required.

## Roadmap

The foundation is the schema, isolation, renderer, and admin. These are the next product slices, in an order that does not require throwing the model away.

1. **Revision history.** `activity_logs` records the action. Store a JSON snapshot per page and entry so an editor can restore a previous published version without a new table shape.
2. **Scheduling.** Add `publish_at` and `unpublish_at` on pages and entries. A scheduled job flips status. The public policies already key off status.
3. **Localization.** Add `locale` to websites, pages, entries, and menu items, unique with the existing slug. Keep one website row per brand rather than one website per language.
4. **Object storage.** Implement the same `put`, `get`, and `delete` signatures in `src/lib/storage.ts` against S3 or R2. Generate previews with `sharp` into a derivative key. Do not store derivatives as new content fields.
5. **Custom roles.** The tables already allow a role with `website_id` set. Add an admin screen that writes roles through a security-definer function. Do not grant `meridian_app` direct writes on `role_permissions`.
6. **Redirects.** A `redirects` table keyed by website and path. Resolve it before the page lookup. Emit 301 or 302 only for published websites.
7. **Preview tokens.** Replace the localhost-only preview cookie for shared staging links. A signed, expiring token selects one website and one draft page. It must not set `app.platform`.
8. **Webhooks.** On publish, POST the website id, entity type, and entity id. Receivers fetch the public read API. Do not send the whole database.
9. **Import and export.** JSON for one website: theme, pages, sections, types, fields, entries, menus, SEO. Media as a separate archive. Refuse unknown section keys on import.
10. **Stronger auth.** TOTP on `users`, session listing, and revocation. Enquiry rate limiting already exists. Extend the same counter pattern to login failures.
11. **Search.** The `search_text` column and `tsvector` index are ready. Add a site search page that queries one website under `app.public_read`.
12. **Editor role tests.** Add a viewer session to `verify-isolation.ts` and assert that publish and field writes fail even if an action forgets its permission check.

## Rules that should stay true

- No industry-specific branch in the renderer.
- No fixed category, field, or homepage assumption in components.
- No migration when an admin adds a field or a section instance.
- No executable code from the database.
- No public query without a website id.
- No CMS write without a permission check and an RLS check.
- No tenant can read or write another tenant’s rows.
