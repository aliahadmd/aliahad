/** Shared form/control classes so light + dark styling stays in one place. */

export const inputClass =
	"w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:focus:border-neutral-600";

/** Add px/py at the call site. */
export const primaryButtonClass =
	"rounded-md bg-neutral-900 text-sm font-medium text-white transition-colors hover:bg-neutral-700 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300";
