import { documentPlainText, parseStoredContent } from "../app/lib/editor/format";
import { renderPostHtml } from "../app/lib/editor/render.server";
import { SITE_LOCALE } from "../app/lib/site";
import type { Post, Settings } from "../database/schema";

function escapeXml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;");
}

function escapeCdata(value: string): string {
	return value.replaceAll("]]>", "]]]]><![CDATA[>");
}

const SUMMARY_MAX_LENGTH = 240;

/**
 * Plain-text excerpt for <description>. Strips markdown syntax only where it
 * is syntax (line prefixes, paired emphasis, fences, math), so hyphens,
 * underscores and dollar signs inside ordinary words survive.
 */
/** Editor posts summarize from document text; legacy posts from their markdown. */
function summarizePost(post: Post): string {
	const stored = parseStoredContent(post.contentJson);
	return stored ? truncateSummary(documentPlainText(stored.doc)) : summarizeMarkdown(post.content);
}

function truncateSummary(summary: string): string {
	if (summary.length <= SUMMARY_MAX_LENGTH) return summary;
	return `${summary.slice(0, SUMMARY_MAX_LENGTH - 3).trimEnd()}...`;
}

function summarizeMarkdown(markdown: string): string {
	const summary = markdown
		.replace(/^(```|~~~)[\s\S]*?^\1\s*$/gm, " ") // fenced code blocks
		.replace(/\$\$[\s\S]*?\$\$/g, " ") // display math
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1") // images -> alt text
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links -> link text
		.replace(/<[^>]*>/g, " ") // raw HTML tags
		.replace(/^\s{0,3}(#{1,6}|>+|[-*+]|\d+[.)])\s+/gm, "") // headings, quotes, lists
		.replace(/^\s{0,3}([-*_])(\s*\1){2,}\s*$/gm, " ") // thematic breaks
		.replace(/(\*\*|__|~~)(\S(?:.*?\S)?)\1/g, "$2") // strong / strikethrough
		.replace(/(^|[^\w*])[*_](\S(?:.*?\S)?)[*_](?=[^\w*]|$)/g, "$1$2") // emphasis
		.replace(/`([^`]*)`/g, "$1") // inline code
		.replace(/\s+/g, " ")
		.trim();
	return truncateSummary(summary);
}

export async function renderRssFeed({
	origin,
	posts,
	settings,
}: {
	origin: string;
	posts: Post[];
	settings: Settings;
}): Promise<string> {
	const siteOrigin = new URL(origin).origin;
	const displayName = settings.displayName.trim() || new URL(siteOrigin).hostname;
	const feedTitle = `${displayName} - Writing`;
	const description = settings.bio.trim() || `Writing by ${displayName}`;
	const writingUrl = new URL("/writing", siteOrigin).href;
	const feedUrl = new URL("/feed.xml", siteOrigin).href;
	const latestUpdatedAt = posts.reduce<Date | null>((latest, post) => {
		return !latest || post.updatedAt > latest ? post.updatedAt : latest;
	}, null);

	const items = await Promise.all(
		posts.map(async (post) => {
		const postUrl = new URL(`/writing/${encodeURIComponent(post.slug)}`, siteOrigin).href;
		const publishedAt = post.publishedAt ?? post.createdAt;
				const excerpt = post.excerpt?.trim() || summarizePost(post) || post.title;
		const content = `<article>${await renderPostHtml(post, { absoluteOrigin: siteOrigin })}</article>`;

		return [
			"<item>",
			`<title>${escapeXml(post.title)}</title>`,
			`<link>${escapeXml(postUrl)}</link>`,
			`<guid isPermaLink="true">${escapeXml(postUrl)}</guid>`,
			`<pubDate>${publishedAt.toUTCString()}</pubDate>`,
			`<dc:creator>${escapeXml(displayName)}</dc:creator>`,
			`<description><![CDATA[${escapeCdata(excerpt)}]]></description>`,
			`<content:encoded><![CDATA[${escapeCdata(content)}]]></content:encoded>`,
			"</item>",
		].join("\n");
	}));

	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">',
		"<channel>",
		`<title>${escapeXml(feedTitle)}</title>`,
		`<link>${escapeXml(writingUrl)}</link>`,
		`<description>${escapeXml(description)}</description>`,
		`<language>${SITE_LOCALE}</language>`,
		`<atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
		latestUpdatedAt ? `<lastBuildDate>${latestUpdatedAt.toUTCString()}</lastBuildDate>` : "",
		...items,
		"</channel>",
		"</rss>",
		"",
	]
		.filter(Boolean)
		.join("\n");
}
