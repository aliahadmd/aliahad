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

const app = new Hono<{ Bindings: Env }>();

// JSON API (auth, likes, admin CRUD, uploads)
app.route("/api", api);

// R2-backed image serving; registered before the SSR catch-all
app.get("/images/:key", serveImage);

// robots.txt + sitemap.xml
app.route("/", seoRoutes);

// Everything else renders through React Router
app.all("*", (c) => {
	const context = new RouterContextProvider();
	context.set(cloudflareContext, { env: c.env, ctx: c.executionCtx as ExecutionContext });
	return requestHandler(c.req.raw, context);
});

export default app;
