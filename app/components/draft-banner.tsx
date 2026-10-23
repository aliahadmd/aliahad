import { draftTime } from "~/lib/use-form-guards";

/** Offer to restore (or drop) edits autosaved in this browser. */
export function DraftBanner({
	savedAt,
	onRestore,
	onDiscard,
}: {
	savedAt: number;
	onRestore: () => void;
	onDiscard: () => void;
}) {
	return (
		<div
			role="status"
			className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
		>
			<span>Unsaved changes from {draftTime.format(savedAt)} were kept in this browser.</span>
			<span className="flex gap-2">
				<button
					type="button"
					onClick={onRestore}
					className="rounded bg-amber-900 px-2.5 py-1 text-xs font-medium text-amber-50 hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950 dark:hover:bg-amber-100"
				>
					Restore
				</button>
				<button
					type="button"
					onClick={onDiscard}
					className="rounded px-2.5 py-1 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900"
				>
					Discard
				</button>
			</span>
		</div>
	);
}
