import { useEffect, useRef } from "react";
import { useTheme } from "~/lib/theme";
import "katex/dist/katex.min.css";

// Mirrors MERMAID_CLASS in ~/lib/markdown.server (not importable client-side)
const MERMAID_SELECTOR = ".mermaid-diagram[data-source]";

let renderCount = 0;

/**
 * Renders markdown that the loader already turned into HTML with
 * renderMarkdown(). Only Mermaid needs the browser: after hydration each
 * placeholder is upgraded to an SVG, and re-rendered when the theme changes.
 */
export function PostBody({ html }: { html: string }) {
	const ref = useRef<HTMLDivElement>(null);
	const { resolvedTheme } = useTheme();

	useEffect(() => {
		const blocks = ref.current?.querySelectorAll<HTMLElement>(MERMAID_SELECTOR);
		if (!blocks?.length) return;
		let cancelled = false;
		(async () => {
			const mermaid = (await import("mermaid")).default;
			mermaid.initialize({
				startOnLoad: false,
				securityLevel: "strict",
				// Throw on bad input instead of drawing Mermaid's error graphic
				suppressErrorRendering: true,
				theme: resolvedTheme === "dark" ? "dark" : "default",
			});
			for (const block of blocks) {
				const source = block.dataset.source ?? "";
				try {
					const { svg } = await mermaid.render(`mermaid-${++renderCount}`, source);
					if (cancelled) return;
					block.innerHTML = svg;
					block.classList.add("my-6", "flex", "justify-center", "overflow-x-auto");
				} catch (error) {
					// Invalid diagram source: keep showing the code fallback
					console.warn("Mermaid:", error);
				}
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [html, resolvedTheme]);

	return (
		<div
			ref={ref}
			className="prose prose-neutral max-w-none prose-headings:font-semibold prose-a:underline-offset-4 dark:prose-invert [&_.mermaid-diagram_svg]:h-auto [&_.mermaid-diagram_svg]:max-w-full"
			dangerouslySetInnerHTML={{ __html: html }}
		/>
	);
}
