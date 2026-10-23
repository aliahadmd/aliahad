import type { ReactNode } from "react";

/** Shown on admin-only draft previews of public pages. */
export function PreviewBanner({ children }: { children?: ReactNode }) {
	return (
		<p
			role="status"
			className="mb-8 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
		>
			{children ?? "Draft preview — only you can see this page. It shows the last saved version."}
		</p>
	);
}
