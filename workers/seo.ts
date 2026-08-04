import { Hono } from "hono";
import {
	listPublishedPosts,
	listRecentPublishedPosts,
} from "../app/lib/data/posts.server";
import { getSettings } from "../app/lib/data/settings.server";
import { getDb } from "../app/lib/db.server";
import { FEED_POST_LIMIT, renderRssFeed } from "./feed";

/**
 * robots.txt, sitemap.xml, and feed.xml, served by the Worker so URLs match the
 * requesting origin (workers.dev today, a custom domain later). Cloudflare's
 * managed robots.txt (content signals) is merged with this at the edge.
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

seoRoutes.get("/sitemap.xml", async (c) => {
	const origin = new URL(c.req.url).origin;
	const posts = await listPublishedPosts(getDb(c.env));
	const urls = [
		`<url><loc>${origin}/</loc></url>`,
		`<url><loc>${origin}/about</loc></url>`,
		`<url><loc>${origin}/writing</loc></url>`,
		// Slugs are validated to [a-z0-9-], so no XML escaping is needed
		...posts.map(
			(post) =>
				`<url><loc>${origin}/writing/${post.slug}</loc><lastmod>${post.updatedAt.toISOString()}</lastmod></url>`,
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
	const xml = renderRssFeed({ origin, posts, settings });

	return c.body(xml, 200, {
		"Content-Type": "application/rss+xml; charset=utf-8",
		"Cache-Control": "public, max-age=3600",
		"X-Content-Type-Options": "nosniff",
	});
});
