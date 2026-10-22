import { lazy, Suspense } from "react";
import { useHydrated } from "~/lib/use-hydrated";
import type { PostEditorProps } from "./post-editor.client";

export type { PostEditorHandle } from "./post-editor.client";

// .client.tsx is excluded from the server bundle; the lazy factory only runs
// after hydration, so Tiptap ships only to the admin editor routes.
const Editor = lazy(() => import("./post-editor.client"));

const fallback = (
	<div className="flex min-h-[60vh] items-start pt-2 text-sm text-neutral-400">Loading editor…</div>
);

export function PostEditor(props: PostEditorProps) {
	const hydrated = useHydrated();
	if (!hydrated) return fallback;
	return (
		<Suspense fallback={fallback}>
			<Editor {...props} />
		</Suspense>
	);
}
