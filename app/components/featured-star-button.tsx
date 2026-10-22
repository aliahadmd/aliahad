function StarIcon({ filled }: { filled: boolean }) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill={filled ? "currentColor" : "none"}
			stroke="currentColor"
			strokeWidth="2"
			strokeLinejoin="round"
			className="h-4 w-4"
			aria-hidden="true"
		>
			<path d="m12 2.5 2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95L12 2.5Z" />
		</svg>
	);
}

/** Admin toggle for "show on the home page" (posts and projects). */
export function FeaturedStarButton({
	featured,
	itemName,
	disabled,
	onToggle,
}: {
	featured: boolean;
	itemName: string;
	disabled?: boolean;
	onToggle: () => void;
}) {
	return (
		<button
			type="button"
			onClick={onToggle}
			disabled={disabled}
			aria-pressed={featured}
			aria-label={featured ? `Unfeature "${itemName}"` : `Feature "${itemName}"`}
			title={featured ? "Featured on the home page" : "Feature on the home page"}
			className={`shrink-0 rounded p-1 transition-colors disabled:opacity-50 ${
				featured
					? "text-amber-500 hover:text-amber-600 dark:text-amber-400 dark:hover:text-amber-300"
					: "text-neutral-300 hover:text-neutral-500 dark:text-neutral-700 dark:hover:text-neutral-500"
			}`}
		>
			<StarIcon filled={featured} />
		</button>
	);
}
