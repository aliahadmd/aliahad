/** Shared form/control classes so light + dark styling stays in one place. */

export const inputClass =
	"w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:focus:border-neutral-600";

/** Add px/py at the call site. */
export const primaryButtonClass =
	"rounded-md bg-neutral-900 text-sm font-medium text-white transition-colors hover:bg-neutral-700 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300";

/** Notion-style property rows of the full-page editors (posts, projects). */
export const propertyLabelClass = "w-24 shrink-0 pt-1.5 text-xs text-neutral-400 dark:text-neutral-500";
export const propertyInputClass =
	"w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-sm text-neutral-700 transition-colors hover:bg-neutral-50 focus:border-neutral-200 focus:bg-white focus:outline-none dark:text-neutral-300 dark:hover:bg-neutral-900 dark:focus:border-neutral-800 dark:focus:bg-neutral-950";
export const fieldErrorClass = "mt-1 px-2 text-xs text-rose-600 dark:text-rose-400";
