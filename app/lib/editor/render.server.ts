import type { JSONContent } from "@tiptap/core";
import { renderToHTMLString } from "@tiptap/static-renderer/pm/html-string";
import katex from "katex";
import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { CODE_LANGUAGES, contentExtensions, MERMAID_LANGUAGE, normalizeCodeLanguage } from "./extensions";
import { EMBED_PROVIDER_LABELS, embedWatchUrl, type EmbedProvider } from "../embeds";
import { CALLOUT_LABELS, calloutTone } from "./block-nodes";
import { parseStoredContent } from "./format";
import { formatDuration } from "./media-nodes";
import { showcaseMediaKind } from "./showcase-nodes";

/**
 * Stored editor JSON → HTML, entirely on the server (no DOM, no editor), so
 * public pages ship none of the editing or highlighting code. Every node
 * that could carry a URL or raw markup is mapped explicitly here; text and
 * attributes are escaped by the static renderer.
 */

// Shiki with the pure-JS regex engine (no WASM) runs fine in Workers. The
// promise is module-level so the grammar load is paid once per isolate.
let highlighterPromise: Promise<HighlighterCore> | null = null;

function getHighlighter(): Promise<HighlighterCore> {
	highlighterPromise ??= createHighlighterCore({
		themes: [import("shiki/themes/github-light.mjs"), import("shiki/themes/github-dark.mjs")],
		langs: [
			import("shiki/langs/typescript.mjs"),
			import("shiki/langs/tsx.mjs"),
			import("shiki/langs/javascript.mjs"),
			import("shiki/langs/jsx.mjs"),
			import("shiki/langs/json.mjs"),
			import("shiki/langs/html.mjs"),
			import("shiki/langs/css.mjs"),
			import("shiki/langs/bash.mjs"),
			import("shiki/langs/python.mjs"),
			import("shiki/langs/go.mjs"),
			import("shiki/langs/rust.mjs"),
			import("shiki/langs/sql.mjs"),
			import("shiki/langs/yaml.mjs"),
			import("shiki/langs/markdown.mjs"),
			import("shiki/langs/diff.mjs"),
			import("shiki/langs/java.mjs"),
			import("shiki/langs/c.mjs"),
			import("shiki/langs/cpp.mjs"),
			import("shiki/langs/csharp.mjs"),
			import("shiki/langs/php.mjs"),
			import("shiki/langs/swift.mjs"),
			import("shiki/langs/kotlin.mjs"),
			import("shiki/langs/dart.mjs"),
		],
		engine: createJavaScriptRegexEngine(),
	}).catch((error: unknown) => {
		// Don't cache a failed load forever
		highlighterPromise = null;
		throw error;
	});
	return highlighterPromise;
}

function escapeHtml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

function join(children: string | string[] | undefined): string {
	return Array.isArray(children) ? children.join("") : (children ?? "");
}

/**
 * Media/links may point at site-relative paths or http(s) (plus mailto: for
 * links); anything else (javascript:, data:, …) is dropped.
 */
function safeUrl(value: unknown, absoluteOrigin?: string, allowMailto = false): string | null {
	if (typeof value !== "string" || !value) return null;
	if (value.startsWith("#")) return value;
	try {
		const url = new URL(value, absoluteOrigin ?? "https://relative.invalid");
		if (allowMailto && url.protocol === "mailto:") return url.href;
		if (url.protocol !== "http:" && url.protocol !== "https:") return null;
		if (!absoluteOrigin && url.origin === "https://relative.invalid") {
			return `${url.pathname}${url.search}${url.hash}`;
		}
		return url.href;
	} catch {
		return null;
	}
}

function renderKatex(latex: unknown, displayMode: boolean, feed: boolean): string {
	return katex.renderToString(typeof latex === "string" ? latex : "", {
		displayMode,
		throwOnError: false,
		// Feed readers have no KaTeX CSS; MathML renders natively
		output: feed ? "mathml" : "htmlAndMathml",
	});
}

/** Media Chrome control bars (web components upgraded client-side by PostBody). */
const VIDEO_CHROME = [
	'<media-play-button slot="centered-chrome" class="video-big-play"></media-play-button>',
	"<media-control-bar>",
	"<media-play-button></media-play-button>",
	"<media-time-display showduration></media-time-display>",
	"<media-time-range></media-time-range>",
	"<media-mute-button></media-mute-button>",
	'<media-playback-rate-button rates="1 1.25 1.5 2"></media-playback-rate-button>',
	"<media-pip-button></media-pip-button>",
	"<media-fullscreen-button></media-fullscreen-button>",
	"</media-control-bar>",
].join("");

const AUDIO_CHROME = [
	"<media-control-bar>",
	"<media-play-button></media-play-button>",
	"<media-time-display></media-time-display>",
	"<media-time-range></media-time-range>",
	"<media-duration-display></media-duration-display>",
	'<media-playback-rate-button rates="1 1.25 1.5 2"></media-playback-rate-button>',
	"<media-mute-button></media-mute-button>",
	"</media-control-bar>",
].join("");

function positiveInt(value: unknown): number | null {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}

/** width/height attributes so the browser reserves space before load. */
function dimensions(attrs: Record<string, unknown>): string {
	const width = positiveInt(attrs.width);
	const height = positiveInt(attrs.height);
	return width && height ? ` width="${width}" height="${height}"` : "";
}

function aspectRatio(attrs: Record<string, unknown>): string {
	const width = positiveInt(attrs.width);
	const height = positiveInt(attrs.height);
	return width && height ? ` style="aspect-ratio:${width}/${height}"` : "";
}

/**
 * One step's media. `decorative` copies (the pinned column's stack) are
 * hidden from assistive tech: each step also carries its own labelled copy.
 */
function showcaseMedia(attrs: Record<string, unknown>, decorative: boolean, absoluteOrigin?: string): string {
	const src = safeUrl(attrs.src, absoluteOrigin);
	if (!src) return "";
	const alt = decorative ? "" : escapeHtml(String(attrs.alt ?? ""));
	if (showcaseMediaKind(attrs.kind) === "video") {
		const poster = safeUrl(attrs.poster, absoluteOrigin);
		const posterAttr = poster ? ` poster="${escapeHtml(poster)}"` : "";
		const label = alt ? ` aria-label="${alt}"` : "";
		// Pinned copies autoplay muted while their step is active (PostBody);
		// the in-step copy has controls
		return decorative
			? `<video src="${escapeHtml(src)}"${posterAttr}${dimensions(attrs)} muted loop playsinline preload="metadata" tabindex="-1"></video>`
			: `<video src="${escapeHtml(src)}"${posterAttr}${dimensions(attrs)}${label} muted loop playsinline controls preload="metadata"></video>`;
	}
	return `<img src="${escapeHtml(src)}" alt="${alt}"${dimensions(attrs)} loading="lazy" decoding="async">`;
}

type RenderOptions = {
	/** Feed mode: absolute URLs, no client-only enhancements, no CSS-dependent output. */
	absoluteOrigin?: string;
};

export async function renderDocumentToHtml(
	doc: JSONContent,
	options: RenderOptions = {},
): Promise<string> {
	const feed = options.absoluteOrigin !== undefined;
	const highlighter = await getHighlighter();
	const loadedLanguages = new Set(highlighter.getLoadedLanguages());

	return renderToHTMLString({
		extensions: contentExtensions(),
		content: doc,
		options: {
			nodeMapping: {
				codeBlock({ node }) {
					const code: string = node.textContent;
										const language = normalizeCodeLanguage(node.attrs.language);
					if (language === MERMAID_LANGUAGE && !feed) {
						// PostBody upgrades this placeholder to a diagram after hydration
						return `<div class="not-prose mermaid-diagram" data-source="${escapeHtml(code)}"><pre class="code-block"><code>${escapeHtml(code)}</code></pre></div>`;
					}
					if (feed || !loadedLanguages.has(language)) {
						return `<pre><code>${escapeHtml(code)}</code></pre>`;
					}
					const highlighted = highlighter.codeToHtml(code, {
						lang: language,
						// CSS variables for both themes; app.css picks one per .dark
						themes: { light: "github-light", dark: "github-dark" },
						defaultColor: false,
					});
					const label = CODE_LANGUAGES[language] ?? language;
					return `<figure class="not-prose code-block" data-language="${escapeHtml(language)}"><figcaption>${escapeHtml(label)}</figcaption>${highlighted}</figure>`;
				},
				inlineMath({ node }) {
					return renderKatex(node.attrs.latex, false, feed);
				},
				blockMath({ node }) {
					return `<div class="math-block">${renderKatex(node.attrs.latex, true, feed)}</div>`;
				},
				image({ node }) {
					const src = safeUrl(node.attrs.src, options.absoluteOrigin);
					if (!src) return "";
					const alt = escapeHtml(String(node.attrs.alt ?? ""));
					const title = node.attrs.title ? ` title="${escapeHtml(String(node.attrs.title))}"` : "";
					const img = `<img src="${escapeHtml(src)}" alt="${alt}"${title}${dimensions(node.attrs)} loading="lazy" decoding="async">`;
					// Animated GIFs: readers who prefer reduced motion get the still frame
					const still = feed ? null : safeUrl(node.attrs.still);
					return still
						? `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${escapeHtml(still)}">${img}</picture>`
						: img;
				},
				video({ node }) {
					const src = safeUrl(node.attrs.src, options.absoluteOrigin);
					if (!src) return "";
					const poster = safeUrl(node.attrs.poster, options.absoluteOrigin);
					const caption = String(node.attrs.caption ?? "");
					const posterAttr = poster ? ` poster="${escapeHtml(poster)}"` : "";
					const figcaption = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : "";
					if (feed) {
						return `<figure><video src="${escapeHtml(src)}"${posterAttr} controls preload="none"></video><figcaption><a href="${escapeHtml(src)}">${escapeHtml(caption || "Watch the video")}</a></figcaption></figure>`;
					}
					const ratio = aspectRatio(node.attrs);
					// Native controls until media-chrome upgrades (PostBody strips them)
					return `<figure class="not-prose media-figure"><media-controller class="video-player"${ratio}><video slot="media" src="${escapeHtml(src)}"${posterAttr} preload="metadata" playsinline controls></video>${VIDEO_CHROME}</media-controller>${figcaption}</figure>`;
				},
				audio({ node }) {
					const src = safeUrl(node.attrs.src, options.absoluteOrigin);
					if (!src) return "";
					const title = String(node.attrs.title ?? "") || "Audio";
					const duration = formatDuration(node.attrs.duration);
					if (feed) {
						return `<p><a href="${escapeHtml(src)}">♪ ${escapeHtml(title)}${duration ? ` (${duration})` : ""}</a></p><audio src="${escapeHtml(src)}" controls preload="none"></audio>`;
					}
					return `<figure class="not-prose audio-card"><figcaption><span class="audio-card-title">${escapeHtml(title)}</span>${duration ? `<span class="audio-card-duration">${duration}</span>` : ""}</figcaption><media-controller audio class="audio-player"><audio slot="media" src="${escapeHtml(src)}" preload="metadata" controls></audio>${AUDIO_CHROME}</media-controller></figure>`;
				},
				videoEmbed({ node }) {
					const provider = node.attrs.provider as EmbedProvider;
					const id = String(node.attrs.videoId ?? "");
					if (!(provider in EMBED_PROVIDER_LABELS) || !/^[A-Za-z0-9_-]{4,20}$/.test(id)) return "";
					const watch = embedWatchUrl({ provider, id });
					const title = String(node.attrs.title ?? "") || `${EMBED_PROVIDER_LABELS[provider]} video`;
					const thumbnail = safeUrl(node.attrs.thumbnail);
					if (feed) {
						return `<p><a href="${escapeHtml(watch)}">${thumbnail ? `<img src="${escapeHtml(thumbnail)}" alt="">` : ""}▶ ${escapeHtml(title)}</a></p>`;
					}
					// Facade: thumbnail + play button; PostBody swaps in the iframe on
					// click (nothing loads from the provider until then). No JS → link.
					// (An <img>, not a CSS background: no URL ever lands inside CSS.)
					const thumb = thumbnail
						? `<img src="${escapeHtml(thumbnail)}" alt="" loading="lazy" decoding="async">`
						: "";
					return `<figure class="not-prose media-figure"><a class="video-embed" href="${escapeHtml(watch)}" target="_blank" rel="noopener noreferrer" data-embed-provider="${provider}" data-embed-id="${escapeHtml(id)}" aria-label="Play: ${escapeHtml(title)}">${thumb}<span class="video-embed-play" aria-hidden="true"></span></a><figcaption>${escapeHtml(title)} <span class="video-embed-provider">· ${EMBED_PROVIDER_LABELS[provider]}</span></figcaption></figure>`;
				},
				callout({ node, children }) {
					const tone = calloutTone(node.attrs.tone);
					const { label, icon } = CALLOUT_LABELS[tone];
					if (feed) {
						return `<blockquote><p><strong>${label}</strong></p>${join(children)}</blockquote>`;
					}
					return `<aside class="callout" data-tone="${tone}" role="note" aria-label="${label}"><span class="callout-icon" aria-hidden="true">${icon}</span><div class="callout-body">${join(children)}</div></aside>`;
				},
				showcase({ node, children }) {
					if (feed) return join(children);
					// The pinned column: one decorative copy per step, crossfaded by
					// PostBody. Steps without media keep the previous step's media.
					const stack: string[] = [];
					node.forEach((step: { attrs: Record<string, unknown> }, _offset: number, index: number) => {
						const media = showcaseMedia(step.attrs, true);
						if (media) {
							stack.push(`<div class="showcase-slide${stack.length === 0 ? " is-active" : ""}" data-step="${index}">${media}</div>`);
						}
					});
					return `<section class="showcase" data-showcase><ol class="showcase-steps">${join(children)}</ol>${
						stack.length > 0 ? `<div class="showcase-media not-prose" aria-hidden="true"><div class="showcase-frame">${stack.join("")}</div></div>` : ""
					}</section>`;
				},
				showcaseStep({ node, children }) {
					const media = showcaseMedia(node.attrs, false, options.absoluteOrigin);
					if (feed) return `${media ? `<figure>${media}</figure>` : ""}${join(children)}`;
					return `<li class="showcase-step">${media ? `<figure class="showcase-step-media not-prose">${media}</figure>` : ""}<div class="showcase-step-body">${join(children)}</div></li>`;
				},
				table({ children }) {
					// Wide tables scroll inside their own box instead of the page
					return `<div class="table-wrap"><table>${join(children)}</table></div>`;
				},
				taskItem({ node, children }) {
					const checked = node.attrs.checked === true;
					return `<li data-type="taskItem" data-checked="${checked}"><input type="checkbox" disabled${checked ? " checked" : ""} aria-label="${checked ? "Done" : "Not done"}"><div>${join(children)}</div></li>`;
				},
			},
			markMapping: {
				link({ mark, children }) {
					const href = safeUrl(mark.attrs.href, options.absoluteOrigin, true);
					if (!href) return join(children);
					const external = /^https?:/i.test(href) && !href.startsWith(options.absoluteOrigin ?? "\0");
					const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : "";
					return `<a href="${escapeHtml(href)}"${attrs}>${join(children)}</a>`;
				},
			},
		},
	});
}

/**
 * A stored document (posts.content_json / settings.about_json) as HTML.
 * Every document is in the editor format; a missing or unreadable one
 * renders as empty rather than falling back to its markdown export.
 */
export async function renderPostHtml(
	post: { contentJson: string | null },
	options: RenderOptions = {},
): Promise<string> {
	const stored = parseStoredContent(post.contentJson);
	return stored ? renderDocumentToHtml(stored.doc, options) : "";
}
