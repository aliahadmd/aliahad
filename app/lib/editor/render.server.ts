import type { JSONContent } from "@tiptap/core";
import { renderToHTMLString } from "@tiptap/static-renderer/pm/html-string";
import katex from "katex";
import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { renderMarkdown } from "../markdown.server";
import { CODE_LANGUAGES, contentExtensions, MERMAID_LANGUAGE, normalizeCodeLanguage } from "./extensions";
import { parseStoredContent } from "./format";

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
					return `<img src="${escapeHtml(src)}" alt="${alt}"${title} loading="lazy" decoding="async">`;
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
 * A post body as HTML: editor documents through renderDocumentToHtml, legacy
 * markdown-only posts (content_json null) through the old markdown pipeline
 * until they are next saved from the editor.
 */
export async function renderPostHtml(
	post: { content: string; contentJson: string | null },
	options: RenderOptions = {},
): Promise<string> {
	const stored = parseStoredContent(post.contentJson);
	if (stored) {
		return renderDocumentToHtml(stored.doc, options);
	}
	return renderMarkdown(post.content, options);
}
