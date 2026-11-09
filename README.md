# aliahad.com

Personal website — a minimal, typography-first blog and portfolio, fully managed from a built-in admin dashboard.

**Live:** https://aliahad.com

## Stack

- **React 19 + React Router 8** (framework mode, SSR) on **Cloudflare Workers**
- **Hono** serving the JSON API under `/api/*`
- **Cloudflare D1** (SQLite) via **Drizzle ORM**, **R2** for media storage
- **Tailwind CSS 4** (+ typography plugin), **Zod 4** validation shared between client and server
- **react-hook-form** + a Notion-style **Tiptap** block editor in the admin (callouts, toggles, tables, code, math, diagrams, images, video, audio, embeds); posts render to HTML on the server
- **Vite 8** with `@cloudflare/vite-plugin`

## Architecture

- Public pages read D1 directly in React Router loaders (no HTTP round-trip) via `app/lib/data/*`.
- All mutations go through the Hono API (`workers/api/*`): auth, post/project/settings CRUD, image uploads, likes.
- `workers/app.ts` is the Worker entry: Hono handles `/api/*` and `/images/:key` (R2 streaming from the storage bucket with immutable cache), serves `robots.txt`/`sitemap.xml`/`feed.xml`, applies baseline security headers to HTML responses, and everything else falls through to React Router SSR.
- Admin auth: passwordless OTP for `ali@aliahad.com` via Cloudflare Email Service (atomic attempt limits, per-IP rate limiting, hourly send cap) → HMAC-signed session cookie (`SESSION_SECRET`) backed by a revocable `admin_sessions` row, enforced by Hono middleware on `/api/admin/*` and React Router middleware on `/admin/*`.
- Post and About content is stored in D1 as editor JSON (plus a markdown export) and rendered to HTML on the server (Tiptap static renderer + Shiki + KaTeX); the browser only adds diagrams, players, embeds, copy buttons and image zoom.
- `www.aliahad.com` permanently redirects to `https://aliahad.com`; every public page declares a canonical URL.

## Development

```bash
pnpm install
cp .dev.vars.example .dev.vars   # set SESSION_SECRET
pnpm db:migrate                  # apply migrations to local D1
pnpm dev                         # http://localhost:5173
```

Log in at `/admin/login` with `ali@aliahad.com`; local `wrangler dev` logs
simulated Email Service messages unless remote bindings are enabled.

### Common tasks

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server (local D1/R2 state in `.wrangler/state`) |
| `pnpm typecheck` | wrangler + react-router typegen, then `tsc -b` |
| `pnpm lint` | oxlint |
| `pnpm db:generate` | Generate a migration from `database/schema.ts` changes |
| `pnpm db:migrate` / `pnpm db:migrate:remote` | Apply migrations locally / to production |
| `pnpm build` | Production build |
| `pnpm run deploy` | Build + `wrangler deploy` |

## Deployment

One-time setup (already done for this account):

```bash
wrangler d1 create aliahaddotcom-db        # id goes in wrangler.jsonc
wrangler r2 bucket create aliahaddotcom-storage
wrangler secret put SESSION_SECRET         # e.g. openssl rand -base64 32
```

Also onboard the configured sender domain for Cloudflare Email Sending in the
dashboard so `noreply@noreply.aliahad.com` can send OTP emails.

Ship changes:

```bash
pnpm db:migrate:remote   # only when there are new migrations
pnpm run deploy
```

## Content model

- **posts** — slug (Unicode-friendly), title, markdown content, excerpt, draft/published, publish date, like count
- **post_likes** — one like per post per visitor (keyed by an HMAC of the IP, never the raw address)
- **projects** — slug, name, tagline, optional external URL + call-to-action, role/client/period, highlights, links, tags, cover image, body document, draft/published, manual sort order
- **settings** — single row: display name, bio, long-form about markdown, avatar (R2 key), X/YouTube/GitHub/WhatsApp/Facebook links, contact email
- **about_entries** — resume-style entries grouped by section (work, education, skills, awards, languages)
- **auth_challenges** — hashed one-time codes for the admin login
- **admin_sessions** — one row per admin login; logging out revokes it

Everything is editable at `/admin`.
