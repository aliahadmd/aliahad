# AGENTS.md

Personal website + blog for Ali Ahad (aliahad.com), with all content managed
from its own `/admin` dashboard. Live: https://aliahad.com

## Stack

- **React 19 + React Router 8 framework mode (SSR)** running on **Cloudflare Workers**
- **Hono 4** serves the JSON API under `/api/*` inside the same Worker
- **Cloudflare D1** (SQLite) via **Drizzle ORM**; **R2** for media storage
- **Tailwind CSS 4** (CSS-first config in `app/app.css`), **Zod 4**, **react-hook-form**, **MDXEditor**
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
- All mutations are client `fetch()` calls to `/api/*` (`workers/api/*`),
  validated with the same Zod schemas the forms use.
- `workers/app.ts` is the Worker entry: Hono handles `/api` (JSON, incl. auth
  + admin CRUD + uploads + likes), `/images/:key` (R2 storage streaming, immutable
  cache), `/robots.txt` + `/sitemap.xml` + `/feed.xml` (`workers/seo.ts` +
  `workers/feed.tsx`), and everything else falls through to the React Router
  SSR handler (baseline security headers + CSP applied to HTML responses) with
  a fresh `RouterContextProvider` per request.

### Map

```
workers/app.ts               Worker entry: Hono → RR fallthrough (+ security headers on HTML)
workers/api/                 Hono routes (auth, likes, admin-*, images) + requireAdmin middleware
workers/seo.ts               robots.txt + sitemap.xml + feed.xml (RSS)
workers/feed.tsx             RSS renderer (PostBody's markdown pipeline as static markup)
database/schema.ts           Drizzle schema (posts, projects, settings, about_entries, auth_challenges)
drizzle/                     Generated + custom seed migrations (committed)
app/routes.ts                Route config (public layout + admin layout)
app/routes/public/           home, about, writing, post (+ layout with SiteHeader)
app/routes/admin/            login, layout (auth middleware), dashboard, post-new/edit, projects, about, settings
app/lib/db.server.ts         Drizzle client factory (getDb(env))
app/lib/context.server.ts    cloudflareContext (env + ctx for loaders)
app/lib/session.server.ts    HMAC session cookie + OTP hashing; shared by Hono AND RR middleware
app/lib/schemas.ts           Zod schemas shared client + server
app/lib/format.ts            UTC-pinned date formatting (hydration-safe)
app/lib/slugify.ts           Title → slug helper
app/lib/data/*.server.ts     All D1 queries (Drizzle)
app/lib/theme.tsx            light/dark/system ThemeProvider + pre-hydration script
app/components/              SiteHeader (nav/menu), PostBody (markdown), MarkdownEditor (MDXEditor), MermaidDiagram, forms, icons
```

Content model: `posts` (slug, markdown, draft/published, likes), `projects`
(name, tagline, optional external URL + action, product/work kind,
draft/published, manual order), `settings` (single row, id=1: profile, avatar
R2 key, social URLs, contact email, long-form about markdown), `about_entries`
(section: work/education/skills/awards/languages), `auth_challenges` (hashed
one-time admin login codes).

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
  from the server bundle. Browser-only components (MDXEditor, Mermaid) render
  behind a `useSyncExternalStore` hydration gate — copy the pattern in
  `app/components/markdown-editor.tsx` / `mermaid-diagram.tsx`.
- Zod schemas **must stay idempotent**: `zodResolver` submits *transformed*
  values (empty string → `null`), and the API validates them again. Any
  optional-field transform must accept its own output — see `optionalUrl`,
  `optionalText`, `optionalEmail` in `app/lib/schemas.ts`. Breaking this
  causes 400s only on the real form path, not on hand-written API tests.
- Shared form classes live in `app/lib/styles.ts` (`inputClass`,
  `primaryButtonClass` — add `px-*/py-*` at the call site).
- Dark mode is class-based (`@custom-variant dark` in `app/app.css`); every
  color utility needs a `dark:` variant. The inline script in `app/root.tsx`
  applies the class pre-paint — keep `suppressHydrationWarning` on `<html>`.
- Auth is a stateless HMAC cookie (`app/lib/session.server.ts`) issued after
  OTP verification for `ali@aliahad.com`, enforced in **two** places that must
  stay in sync: `requireAdmin` Hono middleware on `/api/admin/*` and the RR
  `middleware` export in `app/routes/admin/layout.tsx`.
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
2. **Prism ordering:** the `await import("prismjs")` in
   `app/components/markdown-editor.tsx` must stay *before* the editor chunk
   import. Lexical's bundled Prism language components reference the bare
   `Prism` global and crash the production editor chunk without it.
3. **Vite dep re-optimization:** installing a package while `pnpm dev` runs
   can transiently load two React copies ("Invalid hook call"). Restart the
   dev server after installs; heavy client deps belong in
   `optimizeDeps.include` in `vite.config.ts`.
4. **RR8 ≠ RR7:** `AppLoadContext` no longer exists — loader `context` is a
   `RouterContextProvider` (`createContext`/`get`/`set`), passed as the 2nd
   arg to `createRequestHandler`. Route middleware is stable
   (`Route.MiddlewareFunction[]`). Don't copy RR7 Cloudflare templates.
5. **MDXEditor** reads its `markdown` prop only on mount (remount with `key`
   to reset). Its serializer may escape underscores typed in rich-text mode,
   which breaks LaTeX — complex math is best edited in the source view. New
   code-block languages must be added to `codeMirrorPlugin` languages in
   `markdown-editor.client.tsx` or the editor degrades on those blocks.
6. **Markdown rendering** (`app/components/post-body.tsx`): KaTeX renders
   server-side (`remark-math` + `rehype-katex`); Mermaid renders client-side
   after hydration and re-renders on theme change. `rehype-raw` is enabled
   because content is single-admin-trusted — do not render untrusted markdown
   through this component.
7. **Auth config guard:** OTP verification and `isAuthenticated` hard-fail
   when `SESSION_SECRET`/`ADMIN_EMAIL` are missing. Request-code logs and
   returns a generic response when Email Service is misconfigured.
8. **R2 media objects** are content-hash keyed (dedupe, immutable cache).
   Deleting a post does not delete its uploaded media; `GET /api/admin/images`
   lists the storage bucket.
9. **After deploy**, the first request may hit a not-yet-recycled isolate for
   ~30s — re-probe before concluding something is broken.
10. **Generated types are sacred:** `worker-configuration.d.ts` is pure
   `wrangler types` output — never hand-edit it (regeneration wipes edits and
   breaks `pnpm typecheck`). Secrets absent from `wrangler.jsonc`
   (`SESSION_SECRET`) are declared in `workers/env.d.ts`, which survives
   regeneration.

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
binding `EMAIL`, `ADMIN_EMAIL=ali@aliahad.com`, `AUTH_EMAIL_FROM=noreply@noreply.aliahad.com`,
`nodejs_compat`, observability on. Secret: `SESSION_SECRET` (local value in
`.dev.vars`, never committed; declared for TypeScript in `workers/env.d.ts`).
After changing `wrangler.jsonc`, bindings, or routes, run `pnpm cf-typegen` so
`worker-configuration.d.ts` and `.react-router/types` stay current.
