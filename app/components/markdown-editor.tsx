import { lazy, Suspense, useSyncExternalStore } from "react";

// .client.tsx modules are excluded from the server bundle, and the lazy
// factory never runs during SSR because rendering is gated on hydration.
const Editor = lazy(async () => {
	// @lexical/code (via MDXEditor) bundles Prism language components that
	// reference the bare `Prism` global, and the production bundler can run
	// them before Prism core. Loading prismjs as its own chunk first
	// guarantees window.Prism exists before the editor chunk evaluates.
	await import("prismjs");
	return import("./markdown-editor.client");
});

const noopSubscribe = () => () => {};
function useHydrated() {
	return useSyncExternalStore(
		noopSubscribe,
		() => true,
		() => false,
	);
}

export function MarkdownEditor(props: {
	markdown: string;
	onChange: (value: string) => void;
}) {
	const hydrated = useHydrated();
	const fallback = (
		<div className="flex min-h-72 items-center rounded-md border border-neutral-200 p-4 text-sm text-neutral-400 dark:border-neutral-800">
			Loading editor…
		</div>
	);
	// Server render and first client render match, avoiding hydration mismatch
	if (!hydrated) return fallback;
	return (
		<div className="rounded-md border border-neutral-200 dark:border-neutral-800 [&_.mdxeditor-toolbar]:rounded-t-md">
			<Suspense fallback={fallback}>
				<Editor {...props} />
			</Suspense>
		</div>
	);
}
