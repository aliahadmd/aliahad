import { Hono } from "hono";
import { createRequestHandler, RouterContextProvider } from "react-router";
import { cloudflareContext } from "../app/lib/context.server";
import { api } from "./api";
import { serveMedia } from "./api/images";
import { seoRoutes } from "./seo";

const requestHandler = createRequestHandler(
	() => import("virtual:react-router/server-build"),
	import.meta.env.MODE,
);

/** Sent on every response. HSTS is only meaningful (and only sent) over https. */
const HSTS = "max-age=31536000";

/**
 * Baseline headers on every rendered HTML response. 'unsafe-inline' is
 * required for scripts: React Router inlines hydration state and root.tsx
 * inlines the pre-paint theme script, and there is no nonce plumbing here.
 * img-src stays open to https: (admin-authored posts may show external
 * images; embed thumbnails come from the providers' CDNs). Audio/video are
  * only ever served from R2 (media-src 'self'; blob: for local previews), and the only frames allowed
 * are the two click-to-load video embeds (~/lib/embeds).
 */
const SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
	["Referrer-Policy", "strict-origin-when-cross-origin"],
	["X-Frame-Options", "SAMEORIGIN"],
	[
		"Content-Security-Policy",
		[
			"default-src 'self'",
			"script-src 'self' 'unsafe-inline'",
			"style-src 'self' 'unsafe-inline'",
			"img-src 'self' data: https:",
			"font-src 'self'",
			"connect-src 'self'",
						// blob: lets the editor read a picked video/audio file locally
			// (duration, size, poster frame) before uploading it
			"media-src 'self' blob:",
			"frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
			"object-src 'none'",
			"base-uri 'self'",
			"form-action 'self'",
			"frame-ancestors 'self'",
		].join("; "),
	],
];

const app = new Hono<{ Bindings: Env }>();

// One canonical host: www.<canonical> gets a permanent redirect so search
// engines, sitemap URLs and the host-only session cookie all agree.
app.use("*", async (c, next) => {
	const canonical = c.env.CANONICAL_ORIGIN ? new URL(c.env.CANONICAL_ORIGIN) : null;
	const url = new URL(c.req.url);
	if (canonical && url.hostname === `www.${canonical.hostname}`) {
		return c.redirect(`${canonical.origin}${url.pathname}${url.search}`, 301);
	}
	await next();
	c.res.headers.set("X-Content-Type-Options", "nosniff");
	if (url.protocol === "https:") {
		c.res.headers.set("Strict-Transport-Security", HSTS);
	}
});

// JSON API (auth, likes, admin CRUD, uploads)
app.route("/api", api);

// R2-backed media (images, audio, video; Range-aware); before the SSR catch-all
app.get("/images/:key", serveMedia);
app.get("/media/:key", serveMedia);

// robots.txt + sitemap.xml + feed.xml
app.route("/", seoRoutes);

// Everything else renders through React Router
app.all("*", async (c) => {
	const context = new RouterContextProvider();
	context.set(cloudflareContext, { env: c.env, ctx: c.executionCtx as ExecutionContext });
	const response = await requestHandler(c.req.raw, context);
	if (response.headers.get("Content-Type")?.startsWith("text/html")) {
		for (const [name, value] of SECURITY_HEADERS) {
			response.headers.set(name, value);
		}
	}
	return response;
});

export default app;
