import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

/** Class on the placeholder that PostBody upgrades into a Mermaid diagram. */
export const MERMAID_CLASS = "mermaid-diagram";

function isMermaidPre(node: { children?: unknown[] } | undefined): boolean {
	const child = node?.children?.[0] as
		| { type?: string; properties?: { className?: unknown } }
		| undefined;
	const className = child?.type === "element" ? child.properties?.className : undefined;
	return Array.isArray(className) && className.includes("language-mermaid");
}

const pageComponents: Components = {
	// Unwrap <pre> around mermaid blocks so the diagram isn't styled as code
	pre({ node, children, ...rest }) {
		if (isMermaidPre(node)) {
			return <>{children}</>;
		}
		return <pre {...rest}>{children}</pre>;
	},
	// node is destructured only to keep it off the DOM element
	code({ node: _node, className, children, ...rest }) {
		if (/\blanguage-mermaid\b/.test(className ?? "")) {
			const source = String(children).replace(/\n$/, "");
			// Source stays visible until (and unless) the client renders it
			return (
				<div className={`not-prose ${MERMAID_CLASS}`} data-source={source}>
					<pre className="overflow-x-auto rounded-md bg-neutral-50 p-4 text-xs leading-relaxed text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
						<code>{source}</code>
					</pre>
				</div>
			);
		}
		return (
			<code className={className} {...rest}>
				{children}
			</code>
		);
	},
};

const feedComponents: Components = {
	// RSS clients cannot run Mermaid, so code blocks intentionally stay as source.
	img({ node: _node, ...props }) {
		return <img {...props} loading="lazy" fetchPriority="low" />;
	},
};

/** Rewrites relative links/images to absolute URLs (feed readers need them). */
function absoluteUrlTransform(origin: string) {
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

/**
 * The single markdown pipeline (GFM, KaTeX math, raw HTML), run only on the
 * server so none of it ships to the browser. rehype-raw is safe here: content
 * is authored solely by the site admin, and MDXEditor serializes resized
 * images as raw <img> HTML inside the markdown. Never pass untrusted input.
 *
 * `absoluteOrigin` switches to feed output: absolute URLs, lazy images, and
 * mermaid left as a plain code block.
 */
export function renderMarkdown(content: string, options: { absoluteOrigin?: string } = {}): string {
	const feed = options.absoluteOrigin !== undefined;
	return renderToStaticMarkup(
		<ReactMarkdown
			remarkPlugins={[remarkGfm, remarkMath]}
			rehypePlugins={[rehypeRaw, rehypeKatex]}
			components={feed ? feedComponents : pageComponents}
			urlTransform={feed ? absoluteUrlTransform(options.absoluteOrigin!) : undefined}
		>
			{content}
		</ReactMarkdown>,
	);
}
