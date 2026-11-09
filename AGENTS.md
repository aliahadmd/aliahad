# AGENTS.md

Personal website + blog for Ali Ahad (aliahad.com), with all content managed
from its own `/admin` dashboard. Live: https://aliahad.com

## Stack

- **React 19 + React Router 8 framework mode (SSR)** running on **Cloudflare Workers**
- **Hono 4** serves the JSON API under `/api/*` inside the same Worker
- **Cloudflare D1** (SQLite) via **Drizzle ORM**; **R2** for media storage
- **Tailwind CSS 4** (CSS-first config in `app/app.css`), **Zod 4**, **react-hook-form**, **Tiptap 3** (block editor), **Shiki**, **Media Chrome**
- **Vite 8** (rolldown) + `@cloudflare/vite-plugin`; **pnpm**; **oxlint**; strict TypeScript

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Dev server at `localhost:5173` (local D1/R2 state lives in `.wrangler/state`) |
| `pnpm typecheck` | `wrangler types` + `react-router typegen`, then `tsc -b` |
| `pnpm lint` | oxlint |
| `pnpm build` | Production build into `build/` |
| `pnpm exec vite preview` | Serve the production build at `localhost:4173` in the real Worker runtime |
| `pnpm db:generate` | Generate a migration from `database/schema.ts` (add `--custom` for data/seed migrations) |
| `pnpm db:migrate` | Apply migrations to local D1 |
| `pnpm db:migrate:remote` | Apply migrations to production D1 |
| `pnpm run deploy` | Build + `wrangler deploy` |

Local admin login: `/admin/login`, email `ali@aliahad.com`, OTP delivered by
Cloudflare Email Service. Production secret: `SESSION_SECRET`.

## Architecture — the one rule

**Reads go through React Router loaders; writes go through the Hono API.**

- Loaders call the data layer (`app/lib/data/*.server.ts`) directly with
  Drizzle — never HTTP round-trips to our own API. Bindings reach loaders via
  `context.get(cloudflareContext)` (`app/lib/context.server.ts`).
- All mutations are client calls to `/api/*` (`workers/api/*`) through
  `apiRequest` (`app/lib/api-client.ts`, never throws — surface its `error`),
  validated with the same Zod schemas the forms use.
- Post bodies are **Tiptap JSON** (`posts.content_json`, `{ version, doc }`,
  see `app/lib/editor/format.ts`) rendered to HTML **on the server** by
  `renderPostHtml` (`app/lib/editor/render.server.ts`: Tiptap static
  renderer + Shiki + KaTeX) in loaders and the RSS feed, as is the About
  intro (`settings.about_json`). There is no markdown renderer: every stored
  document is editor JSON (the markdown `content`/`about` columns are a
  write-only export). The browser only receives HTML (`PostBody`) and lazily
  enhances it (Mermaid, players, embeds, code copy, image zoom).
- `workers/app.ts` is the Worker entry: a first middleware 301s
  `www.<CANONICAL_ORIGIN>` to the canonical host and adds `nosniff` + HSTS to
  every response; then Hono handles `/api` (JSON, incl. auth
  + admin CRUD + uploads + likes), `/images/:key` and `/media/:key` (R2
  streaming with Range/conditional support, immutable cache), `/robots.txt` + `/sitemap.xml` + `/feed.xml` (`workers/seo.ts` +
  `workers/feed.tsx`), and everything else falls through to the React Router
  SSR handler (baseline security headers + CSP applied to HTML responses) with
  a fresh `RouterContextProvider` per request.

### Map

```
workers/app.ts               Worker entry: canonical-host redirect → Hono → RR fallthrough (+ security headers)
workers/api/                 Hono routes (auth, likes, contact, admin-* incl. inquiries, images + media multipart uploads, embeds resolver) + requireAdmin + rateLimit; errors.ts (unique-constraint check)
workers/seo.ts               robots.txt + sitemap.xml + feed.xml (RSS) + favicon.ico redirect
workers/feed.tsx             RSS renderer (renderPostHtml with absolute URLs + feed-safe fallbacks)
database/schema.ts           Drizzle schema (posts, post_likes, projects, inquiries, settings, about_entries, auth_challenges, admin_sessions)
drizzle/                     Generated + custom seed migrations (committed)
app/routes.ts                Route config (public layout + admin layout)
app/routes/public/           home, about, writing, post, products + work (archives), project (one module for /products/:slug + /work/:slug), contact (+ layout with SiteHeader)
app/routes/admin/            login, layout (auth middleware + new-inquiry count), dashboard, post-new/edit, projects (list), project-new/edit, inquiries, about (intro card + entries), about-intro (full-page intro editor), settings
app/lib/db.server.ts         Drizzle client factory (getDb(env))
app/lib/context.server.ts    cloudflareContext (env + ctx for loaders)
app/lib/session.server.ts    Signed session cookie backed by admin_sessions + OTP hashing; shared by Hono AND RR middleware
app/lib/editor/extensions.ts Tiptap content schema shared by editor + server renderer (+ CODE_LANGUAGES)
app/lib/editor/format.ts     Stored document format/version (Tiptap-free; used by schemas.ts)
app/lib/editor/render.server.ts  JSON → HTML (static renderer, Shiki, KaTeX, media players, URL allowlist); renderPostHtml
app/lib/editor/media-nodes.ts    Video / Audio / VideoEmbed nodes + MediaImage (width/height/GIF still)
app/lib/editor/showcase-nodes.ts Showcase / ShowcaseStep (scrollytelling: step text + one image/video each)
app/lib/media.ts             Upload rules: MIME → kind/ext/containers, size limits, magic-byte sniffing, key pattern
app/lib/embeds.ts            YouTube/Vimeo URL parsing + player/watch URLs (shared by editor, API, renderer)
app/lib/api-client.ts        apiRequest(): browser fetch wrapper for /api (network + HTTP errors as values)
app/lib/public-layout.ts     usePublicLayoutData()/findPublicLayoutData(): settings+projects+origin loaded once by the public layout
app/lib/site.ts              Site constants (locale, list limits, notice timing)
app/lib/labels.ts            Display labels shared by public + admin (project actions, PROJECT_GROUPS = kind/label/path, about sections)
app/lib/project-groups.ts    projectGroup()/projectGroupMeta()/projectPath() (archive + detail page URLs)
app/lib/project-details.ts   Per-type project fields (product pricing/platforms/…, work role/period/client), limits, formatPrice()
app/lib/project-form-values.ts  Stored project ↔ ProjectForm values
app/lib/contact.server.ts    Signed render-time token for the contact form (min fill time, max age)
app/lib/use-form-guards.ts   Full-page editor hooks: leave guard, ⌘S, saved notice, local draft autosave
app/lib/seo.ts               canonical + og:url meta tags
app/lib/storage.ts           localStorage helpers that never throw
app/lib/schemas.ts           Zod schemas shared client + server
app/lib/format.ts            UTC-pinned date formatting (hydration-safe)
app/lib/slugify.ts           Title → slug helper (Unicode-aware; Latin diacritics folded)
app/lib/data/*.server.ts     All D1 queries (Drizzle); media.server.ts finds unreferenced R2 images
app/lib/theme.tsx            light/dark/system ThemeProvider (useSyncExternalStore) + pre-hydration script
app/components/post-editor/  Notion-style block editor (Tiptap): slash menu, drag handle, bubble toolbar, media upload (paste/drop/pick), node views (incl. showcase-views)
app/components/              SiteHeader (nav/menu), PostForm + ProjectForm + AboutIntroForm (full-page editors), Field, DraftBanner, PreviewBanner, AdminShell (admin sidebar: docked + collapsible on md+, drawer on mobile), PostBody (server HTML + Mermaid/media/embeds/copy buttons), ImageLightbox (click-to-zoom <dialog>), forms, icons
```

Content model: `posts` (slug, `content_json` document + derived markdown
`content`, draft/published, likes, `featured` →
listed on the home page; falls back to the latest posts when none are), `post_likes`
(one row per post + HMAC'd visitor IP; dedupes likes), `projects`
(product/work kind, slug unique per kind → page at `/products/<slug>` or
`/work/<slug>`, name, tagline, optional external URL + action, cover, body
document like posts, JSON `tags`/`links`/`highlights` and per-type `details`
(`~/lib/project-details`: product pricing in cents + currency, platforms,
availability, inquiries on/off; work role/period/client), draft/published,
manual order, `featured` → on the home page; every published item is listed
on `/products` or `/work`), `inquiries` (contact-form messages, optionally
about a product; status new/replied/archived), `settings` (single row, id=1: profile, avatar
R2 key, social URLs, contact email, long-form about markdown), `about_entries`
(section: work/education/skills/awards/languages), `settings.about_json` (the
About intro as a block-editor document, like posts; unpublished edits live in
`about_draft_json` until published), `auth_challenges` (hashed
one-time admin login codes, kept 24h so the hourly send cap can count them),
`admin_sessions` (one row per login; logout revokes it).

Contact flow: `/contact` (optionally `?product=<slug>` from a product's
"Contact to buy") posts to `/api/contact`: per-IP `CONTACT_RATE_LIMITER`,
honeypot `website` + a signed render-time token (too fast → silently
dropped, stale → 400), stored in `inquiries`, then one email to
`ADMIN_EMAIL` with Reply-To = the visitor (via `waitUntil`; the row is the
record if mail fails). Visitors are never emailed. Admin → Inquiries lists
them (sidebar badge = count of `new`).

## Database workflow

1. Edit `database/schema.ts`
2. `pnpm exec drizzle-kit generate --name <name>` (schema) or
   `pnpm exec drizzle-kit generate --custom --name <name>` (seed/data SQL)
3. `pnpm db:migrate` locally; run `pnpm db:migrate:remote` **before** deploying
   code that depends on the change

Drizzle-kit only generates; wrangler applies (`migrations_dir: "drizzle"` in
`wrangler.jsonc`). Migrations are committed. `settings` is upserted with
`onConflictDoUpdate` on id=1 — a settings `PUT` replaces the whole row, so
read current values before writing production data.

## Conventions

- `.server.ts` modules are server-only; `.client.tsx` modules are excluded
  from the server bundle. Browser-only components (the block editor, Mermaid) render
  behind the `useHydrated()` gate (`app/lib/use-hydrated.ts`) or in effects
  (see `PostBody`'s Mermaid upgrade).
- Never touch `localStorage` directly — use `app/lib/storage.ts`; browsers
  that block site data make every access throw.
- Zod schemas **must stay idempotent**: `zodResolver` submits *transformed*
  values (empty string → `null`), and the API validates them again. Any
  optional-field transform must accept its own output — see `optionalUrl`,
  `optionalText`, `optionalEmail` in `app/lib/schemas.ts`. Breaking this
  causes 400s only on the real form path, not on hand-written API tests.
- Shared form classes live in `app/lib/styles.ts` (`inputClass`,
  `primaryButtonClass` — add `px-*/py-*` at the call site).
- Dark mode is class-based (`@custom-variant dark` in `app/app.css`); every
  color utility needs a `dark:` variant, except `bg-page` (`--paper`: soft grey
  in light mode, `neutral-950` in dark) and the text tones below.
- **Typography:** Source Serif 4 (variable weight + optical size, self-hosted
  in `public/fonts/source-serif-4`, Latin subsets, upright Latin preloaded in
  `root.tsx`) for everything; Departure Mono for small labels/dates, only at
  `text-[11px]` (its pixel grid; 12px blurs). Secondary text uses the
  semantic tones `text-secondary` (taglines, subtitles) and `text-meta`
  (dates, labels, hints), which carry their own dark values and pass WCAG AA on
  `bg-page`; don't reintroduce `text-neutral-400`/`text-neutral-500` for
  readable text (4.2:1 or worse on the grey page).
  Running text uses old-style figures; headings, tables and `.font-mono`
  force lining tabular figures. Long-form bodies are `md:prose-lg` (18px)
  in both `PostBody` and the editor. The inline script in `app/root.tsx`
  applies the class pre-paint — keep `suppressHydrationWarning` on `<html>`.
- Auth is an HMAC-signed cookie carrying a session id that must also be live
  in `admin_sessions` (`app/lib/session.server.ts`), issued after OTP
  verification for `ali@aliahad.com`, enforced in **two** places that must
  stay in sync: `requireAdmin` Hono middleware on `/api/admin/*` and the RR
  `middleware` export in `app/routes/admin/layout.tsx`. OTP attempts are
  claimed with a single atomic `UPDATE … RETURNING` before the code is
  checked — never go back to read-then-increment (parallel guesses bypass it).
- Home-page sections follow one pattern: a static heading (never a link),
  featured items (or the first few as a fallback until any are featured), then
  a separate "All … →" link to the archive page.
- Public child routes must not re-query settings/projects: read them via
  `~/lib/public-layout` (components) or `findPublicLayoutData(matches)` (meta),
  and add `canonicalTags()` to every public page's meta.
- URLs stored from forms are http(s) only (`webUrl` in `schemas.ts`); slugs are
  Unicode (`slugPattern`) — always `encodeURIComponent` them in URLs you build
  outside `<Link>`.
- Route types come from `react-router typegen`:
  `import type { Route } from "./+types/<file>"`. Meta functions receive
  `loaderData` (RR8 renamed it from RR7's `data`).
- Hono registration order matters: static paths (e.g. `/reorder`) before
  parameterized (`/:id`); the `/api` JSON 404 catch-all stays last.
- Match existing style: tabs, kebab-case filenames, latest package versions.

## Gotchas (hard-won — do not regress)

1. **Dev ≠ prod bundling.** Dev pre-bundles with esbuild; production uses
   rolldown, whose CJS interop has broken things dev never showed. Always
   verify UI changes against the real production build
   (`pnpm build && pnpm exec vite preview`) before deploying.
2. **The block editor reads its content on mount only.** `PostEditor`'s
   `initialContent` is ignored afterwards; remount with a
   new `key` to replace the document (see draft restore in `post-form.tsx`).
3. **Vite dep re-optimization:** installing a package while `pnpm dev` runs
   can transiently load two React copies ("Invalid hook call"). Restart the
   dev server after installs; heavy client deps belong in
   `optimizeDeps.include` in `vite.config.ts`.
4. **RR8 ≠ RR7:** `AppLoadContext` no longer exists — loader `context` is a
   `RouterContextProvider` (`createContext`/`get`/`set`), passed as the 2nd
   arg to `createRequestHandler`. Route middleware is stable
   (`Route.MiddlewareFunction[]`). Don't copy RR7 Cloudflare templates.
5. **Unsaved-changes tracking ignores editor-made changes.** Loading a
   document can change it (markdown import, trailing paragraph); `PostEditor`
   reports those via `onNormalized` (transactions whose own step didn't
   change the doc) and the form re-baselines instead of marking itself dirty.
   Autosave is a *local* draft (`post-draft:<id>` in localStorage), never a
   server write — restoring it is always an explicit choice. New code
   languages go in `CODE_LANGUAGES` (+ a Shiki grammar import in
   `render.server.ts`).
6. **Rendering stays on the server.** Shiki, KaTeX and the Tiptap static
   renderer must never be imported into client components (that re-adds
   hundreds of KB to public pages). Mermaid blocks become
   `.mermaid-diagram[data-source]` placeholders that `PostBody` upgrades
   after hydration (re-rendered on theme change, `suppressErrorRendering` so
   bad diagrams keep the source fallback). There is no raw-HTML node: the
   renderer only emits markup from explicit node/mark mappings. The
   markdown columns are exports for backups/summaries — nothing renders
   them, and nothing should start to.
7. **Auth config guard:** OTP verification and `isAuthenticated` hard-fail
   when `SESSION_SECRET`/`ADMIN_EMAIL` are missing. Request-code logs and
   returns a generic response when Email Service is misconfigured.
8. **R2 media objects** are content-hash keyed (dedupe, immutable cache) and
   typed from their magic bytes, not the browser's claim. Deleting a post does
   not delete its media; Settings → "Unused uploads" lists unreferenced
   objects, and `DELETE /api/admin/images/:key` refuses (409) anything a post,
   the about text or the avatar still references.
11. **CSP vs inlined assets:** `font-src 'self'` blocks `data:` fonts, so
   `build.assetsInlineLimit` in `vite.config.ts` never inlines font files
   (KaTeX's small glyph fonts were silently failing before).
9. **After deploy**, the first request may hit a not-yet-recycled isolate for
   ~30s — re-probe before concluding something is broken.
10. **Generated types are sacred:** `worker-configuration.d.ts` is pure
   `wrangler types` output — never hand-edit it (regeneration wipes edits and
   breaks `pnpm typecheck`). Secrets absent from `wrangler.jsonc`
   (`SESSION_SECRET`) are declared in `workers/env.d.ts`, which survives
   regeneration.

12. **Tiptap content schema = render contract.** Every node/mark in
   `contentExtensions()` must render correctly through
   `renderDocumentToHtml`; anything carrying a URL or raw markup gets an
   explicit `nodeMapping`/`markMapping` (see image, link). The editor may
   only *extend* nodes (node views), never change names/attrs, or stored
   documents stop rendering. Changing the format means bumping
   `CONTENT_FORMAT_VERSION` and handling the old shape in
   `parseStoredContent`.
13. **Math commands read stale state inside chains:** `insertInlineMath` /
   `insertBlockMath` default to `editor.state.selection`, not the chain's
   transaction — always pass `pos` explicitly after `deleteRange`.
14. **pnpm 12 (rc) can write an importer entry without its peer suffix**
   (e.g. `version: 3.32.0` instead of `3.32.0(@tiptap/core…)`), leaving a
   dangling `node_modules` symlink. If a freshly added package "can't be
   found", compare its importer entry in `pnpm-lock.yaml` with its snapshot
   key.

15. **Media pipeline.** Images ≤ 10 MB go up in one request (content-hash
   keys under `/images`); audio ≤ 50 MB / video ≤ 500 MB use R2 multipart
   (`/api/admin/media/uploads`, 10 MB parts, UUID keys under `/media`)
   because Workers cap request bodies at ~100 MB. The Worker re-sniffs the
   stored bytes on completion and deletes mismatches. Posters, GIF stills,
   dimensions and durations are captured in the browser before upload
   (that needs `media-src blob:` in the CSP). Public players are Media Chrome
   web components rendered server-side around a native `<video>/<audio
   controls>` fallback; `PostBody` lazy-loads `media-chrome` only on pages
   with media and strips the native controls. YouTube/Vimeo are click-to-load
   facades; CSP `frame-src` allows exactly youtube-nocookie.com and
   player.vimeo.com — add a provider in `~/lib/embeds` *and* the CSP together.

16. **SQLite can't `ALTER TABLE … ADD` a column with a computed default**
   (`unixepoch()`): use a constant default in `schema.ts` and backfill in
   the migration (see `drizzle/0013_…`: `projects.updated_at`, slugs).
   Projects saved before per-type details existed have `details = {}`;
   `hasPricing()` keeps them from showing the default "Free".

17. **Showcase = progressive enhancement.** The server HTML is a plain
   stacked list (each step carries its own labelled image/video) plus an
   `aria-hidden` stack of decorative copies; `PostBody` adds `.is-enhanced`,
   and only then (≥1024px, `SHOWCASE_PINNED_QUERY` ↔ app.css) does the
   media column pin and crossfade via an `IntersectionObserver` on a line
   across the middle of the viewport. Videos autoplay muted only while
   visible, pinned and without reduced motion. The block breaks out of the
   reading column with negative `margin-inline` (never `transform`, and no
   `overflow: hidden` on ancestors — both break `position: sticky`). Feeds
   and phones get the steps in order.

18. **Draft preview** = the public page itself: `post.tsx` / `project.tsx`
   fall back to an any-status lookup only when no published row matches
   *and* the admin session is valid, then render a banner and send
   `Cache-Control: private, no-store` + `X-Robots-Tag: noindex` (+ robots
   meta). Never add caching to those routes without keeping drafts out of it.
   The About intro is always live, so it has a draft *revision* instead
   (`settings.about_draft_json`: Save draft / Preview / Publish / Discard in
   `AboutIntroForm`); `/about?preview=draft` renders it for the admin only.
   `getSettings()` returns `SiteSettings` (profile columns only) because the
   public layout ships it to every page: never widen it to the About text or
   its draft.

## Ship checklist

1. `pnpm typecheck && pnpm lint`
2. `pnpm build`, then verify at `pnpm exec vite preview` (changed pages render,
   admin login works, browser console clean)
3. New migrations? `pnpm db:migrate:remote` first
4. `pnpm run deploy`
5. Spot-check the live URL (see gotcha 9)
6. Commit — imperative subject, body explaining why

## Bindings / env

`wrangler.jsonc`: D1 binding `DB` (`aliahaddotcom-db`, `migrations_dir:
"drizzle"`), R2 binding `STORAGE` (`aliahaddotcom-storage`), Email Service
binding `EMAIL`, rate limiters `AUTH_RATE_LIMITER` (10/min per IP on
request/verify-code), `LIKE_RATE_LIMITER` (30/min per IP) and
`CONTACT_RATE_LIMITER` (5/min per IP on the contact form),
`ADMIN_EMAIL=ali@aliahad.com`, `AUTH_EMAIL_FROM=noreply@noreply.aliahad.com`,
`CANONICAL_ORIGIN=https://aliahad.com` (other `www.` host redirects there),
`nodejs_compat`, observability on. Secret: `SESSION_SECRET` (local value in
`.dev.vars`, never committed; declared for TypeScript in `workers/env.d.ts`).
After changing `wrangler.jsonc`, bindings, or routes, run `pnpm cf-typegen` so
`worker-configuration.d.ts` and `.react-router/types` stay current.
