# aliahad.com

Personal website — a minimal, typography-first blog and portfolio, fully managed from a built-in admin dashboard.

**Live:** https://aliahaddotcom.aliahad.workers.dev

## Stack

- **React 19 + React Router 8** (framework mode, SSR) on **Cloudflare Workers**
- **Hono** serving the JSON API under `/api/*`
- **Cloudflare D1** (SQLite) via **Drizzle ORM**, **R2** for image storage
- **Tailwind CSS 4** (+ typography plugin), **Zod 4** validation shared between client and server
- **react-hook-form** + **MDXEditor** (WYSIWYG markdown) in the admin
- **Vite 8** with `@cloudflare/vite-plugin`

## Architecture

- Public pages read D1 directly in React Router loaders (no HTTP round-trip) via `app/lib/data/*`.
- All mutations go through the Hono API (`workers/api/*`): auth, post/project/settings CRUD, image uploads, likes.
- `workers/app.ts` is the Worker entry: Hono handles `/api/*` and `/images/:key` (R2 streaming with immutable cache), everything else falls through to React Router SSR.
- Admin auth: single-admin password (`ADMIN_PASSWORD` secret) → stateless HMAC-signed session cookie (`SESSION_SECRET`), enforced by Hono middleware on `/api/admin/*` and React Router middleware on `/admin/*`.
- Markdown is stored in D1 and rendered with react-markdown (+ GFM) inside typography-plugin prose.

## Development

```bash
pnpm install
cp .dev.vars.example .dev.vars   # set ADMIN_PASSWORD + SESSION_SECRET
pnpm db:migrate                  # apply migrations to local D1
pnpm dev                         # http://localhost:5173
```

Log in at `/admin/login` with your `.dev.vars` password.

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
wrangler r2 bucket create aliahaddotcom-images
wrangler secret put ADMIN_PASSWORD
wrangler secret put SESSION_SECRET         # e.g. openssl rand -base64 32
```

Ship changes:

```bash
pnpm db:migrate:remote   # only when there are new migrations
pnpm run deploy
```

## Content model

- **posts** — slug, title, markdown content, excerpt, draft/published, publish date, like count
- **projects** — name, tagline, optional external URL, manual sort order
- **settings** — single row: display name, bio, avatar (R2 key), X/YouTube/GitHub links

Everything is editable at `/admin`.
