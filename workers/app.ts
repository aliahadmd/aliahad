import { Hono } from "hono";
import { createRequestHandler, RouterContextProvider } from "react-router";
import { cloudflareContext } from "../app/lib/context.server";
import { api } from "./api";
import { serveImage } from "./api/images";
import { seoRoutes } from "./seo";

const requestHandler = createRequestHandler(
	() => import("virtual:react-router/server-build"),
	import.meta.env.MODE,
);

/**
 * Baseline headers on every rendered HTML response. 'unsafe-inline' is
 * required for scripts: React Router inlines hydration state and root.tsx
 * inlines the pre-paint theme script, and there is no nonce plumbing here.
 * img/media/frame stay open to https: because admin-authored markdown may
 * embed external content.
 */
const SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
	["X-Content-Type-Options", "nosniff"],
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
			"media-src https:",
			"frame-src https:",
			"object-src 'none'",
			"base-uri 'self'",
			"form-action 'self'",
			"frame-ancestors 'self'",
		].join("; "),
	],
];

const app = new Hono<{ Bindings: Env }>();

// JSON API (auth, likes, admin CRUD, uploads)
app.route("/api", api);

// R2-backed image serving; registered before the SSR catch-all
app.get("/images/:key", serveImage);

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
