import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { Post, Settings } from "../database/schema";

export const FEED_POST_LIMIT = 20;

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

function summarizeMarkdown(markdown: string): string {
	const summary = markdown
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/<[^>]*>/g, " ")
		.replace(/[`*_>#~$-]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();

	if (summary.length <= 240) return summary;
	return `${summary.slice(0, 237).trimEnd()}...`;
}

function createUrlTransform(origin: string) {
	return (value: string): string => {
		const safeValue = defaultUrlTransform(value);
		if (!safeValue || safeValue.startsWith("#")) return safeValue;

		try {
			const url = new URL(safeValue, origin);
			return url.protocol === "http:" || url.protocol === "https:" ? url.href : safeValue;
		} catch {
			return safeValue;
		}
	};
}

const feedComponents: Components = {
	// RSS clients cannot run Mermaid, so code blocks intentionally stay as source.
	img({ node: _node, ...props }) {
		return <img {...props} loading="lazy" fetchPriority="low" />;
	},
};

function renderPostContent(content: string, origin: string): string {
	return renderToStaticMarkup(
		<article>
			<ReactMarkdown
				remarkPlugins={[remarkGfm, remarkMath]}
				rehypePlugins={[rehypeRaw, rehypeKatex]}
				components={feedComponents}
				urlTransform={createUrlTransform(origin)}
			>
				{content}
			</ReactMarkdown>
		</article>,
	);
}

export function renderRssFeed({
	origin,
	posts,
	settings,
}: {
	origin: string;
	posts: Post[];
	settings: Settings;
}): string {
	const siteOrigin = new URL(origin).origin;
	const displayName = settings.displayName.trim() || new URL(siteOrigin).hostname;
	const feedTitle = `${displayName} - Writing`;
	const description = settings.bio.trim() || `Writing by ${displayName}`;
	const writingUrl = new URL("/writing", siteOrigin).href;
	const feedUrl = new URL("/feed.xml", siteOrigin).href;
	const latestUpdatedAt = posts.reduce<Date | null>((latest, post) => {
		return !latest || post.updatedAt > latest ? post.updatedAt : latest;
	}, null);

	const items = posts.map((post) => {
		const postUrl = new URL(`/writing/${encodeURIComponent(post.slug)}`, siteOrigin).href;
		const publishedAt = post.publishedAt ?? post.createdAt;
		const excerpt = post.excerpt?.trim() || summarizeMarkdown(post.content) || post.title;
		const content = renderPostContent(post.content, siteOrigin);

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
	});

	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">',
		"<channel>",
		`<title>${escapeXml(feedTitle)}</title>`,
		`<link>${escapeXml(writingUrl)}</link>`,
		`<description>${escapeXml(description)}</description>`,
		'<language>en</language>',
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
