import type { ReactNode } from "react";

/** Label wrapping its control, with the validation message underneath. */
export function Field({
	label,
	hint,
	error,
	className,
	children,
}: {
	label: string;
	hint?: string;
	error?: string;
	className?: string;
	children: ReactNode;
}) {
	return (
		<div className={className}>
			<label className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
				{label}
				{hint && <span className="ml-1 font-normal text-neutral-400 dark:text-neutral-500">{hint}</span>}
				{children}
			</label>
			{error && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
		</div>
	);
}
