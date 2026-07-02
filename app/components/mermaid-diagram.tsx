import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useTheme } from "~/lib/theme";

const noopSubscribe = () => () => {};
function useHydrated() {
	return useSyncExternalStore(
		noopSubscribe,
		() => true,
		() => false,
	);
}

/**
 * Renders a ```mermaid code block as an SVG diagram. Mermaid needs a real
 * DOM, so the server (and pre-hydration client) shows the source as a
 * fallback and the diagram appears after hydration.
 */
export function MermaidDiagram({ code }: { code: string }) {
	const hydrated = useHydrated();
	const { resolvedTheme } = useTheme();
	const id = useId().replace(/[^a-zA-Z0-9]/g, "");
	const [svg, setSvg] = useState<string | null>(null);

	useEffect(() => {
		if (!hydrated) return;
		let cancelled = false;
		(async () => {
			try {
				const mermaid = (await import("mermaid")).default;
				mermaid.initialize({
					startOnLoad: false,
					securityLevel: "strict",
					theme: resolvedTheme === "dark" ? "dark" : "default",
				});
				const rendered = await mermaid.render(`mermaid-${id}`, code);
				if (!cancelled) setSvg(rendered.svg);
			} catch (error) {
				// Invalid diagram source: keep showing the code fallback
				console.warn("Mermaid:", error);
				document.getElementById(`mermaid-${id}`)?.remove();
				if (!cancelled) setSvg(null);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [hydrated, code, resolvedTheme, id]);

	if (!svg) {
		return (
			<pre className="not-prose overflow-x-auto rounded-md bg-neutral-50 p-4 text-xs leading-relaxed text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
				<code>{code}</code>
			</pre>
		);
	}
	return (
		<div
			className="not-prose my-6 flex justify-center overflow-x-auto [&_svg]:h-auto [&_svg]:max-w-full"
			dangerouslySetInnerHTML={{ __html: svg }}
		/>
	);
}
