import { Hono } from "hono";
import {
	listPublishedPostSummaries,
	listRecentPublishedPosts,
} from "../app/lib/data/posts.server";
import { listPublishedProjects } from "../app/lib/data/projects.server";
import { getSettings } from "../app/lib/data/settings.server";
import { getDb } from "../app/lib/db.server";
import { PROJECT_GROUPS } from "../app/lib/labels";
import { projectPath } from "../app/lib/project-groups";
import { FEED_POST_LIMIT } from "../app/lib/site";
import { renderRssFeed } from "./feed";

/**
 * robots.txt, sitemap.xml, feed.xml and the favicon.ico redirect, served by the Worker so URLs match the
 * requesting origin (non-canonical hosts are already redirected in
 * workers/app.ts). Cloudflare's managed robots.txt (content signals) is merged
 * with this at the edge.
 */
export const seoRoutes = new Hono<{ Bindings: Env }>();

seoRoutes.get("/robots.txt", (c) => {
	const origin = new URL(c.req.url).origin;
	const body = [
		"User-agent: *",
		"Allow: /",
		"Disallow: /admin",
		"Disallow: /api",
		"",
		`Sitemap: ${origin}/sitemap.xml`,
		"",
	].join("\n");
	return c.text(body, 200, { "Cache-Control": "public, max-age=3600" });
});

// Browsers probe /favicon.ico regardless of <link rel="icon">
seoRoutes.get("/favicon.ico", (c) => c.redirect("/favicon.svg", 301));

seoRoutes.get("/sitemap.xml", async (c) => {
	const origin = new URL(c.req.url).origin;
	const db = getDb(c.env);
	const [posts, projects] = await Promise.all([
		listPublishedPostSummaries(db),
		listPublishedProjects(db),
	]);
	const urls = [
		`<url><loc>${origin}/</loc></url>`,
		`<url><loc>${origin}/about</loc></url>`,
		`<url><loc>${origin}/writing</loc></url>`,
		...PROJECT_GROUPS.map(({ path }) => `<url><loc>${origin}${path}</loc></url>`),
		`<url><loc>${origin}/contact</loc></url>`,
		// Slugs are Unicode; percent-encoding makes them both a
		// valid URL and XML-safe
		...posts.map(
			(post) =>
				`<url><loc>${origin}/writing/${encodeURIComponent(post.slug)}</loc><lastmod>${post.updatedAt.toISOString()}</lastmod></url>`,
		),
		...projects.map(
			(project) =>
				`<url><loc>${origin}${projectPath(project)}</loc><lastmod>${project.updatedAt.toISOString()}</lastmod></url>`,
		),
	];
	const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
	return c.body(xml, 200, {
		"Content-Type": "application/xml; charset=utf-8",
		"Cache-Control": "public, max-age=3600",
	});
});

seoRoutes.get("/feed.xml", async (c) => {
	const origin = new URL(c.req.url).origin;
	const db = getDb(c.env);
	const [settings, posts] = await Promise.all([
		getSettings(db),
		listRecentPublishedPosts(db, FEED_POST_LIMIT),
	]);
	const xml = await renderRssFeed({ origin, posts, settings });

	return c.body(xml, 200, {
		"Content-Type": "application/rss+xml; charset=utf-8",
		"Cache-Control": "public, max-age=3600",
	});
});
