import { useEffect, useState } from "react";

function HeartIcon({ filled }: { filled: boolean }) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill={filled ? "currentColor" : "none"}
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			className="h-3.5 w-3.5"
			aria-hidden="true"
		>
			<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
		</svg>
	);
}

export function LikeButton({ slug, initialCount }: { slug: string; initialCount: number }) {
	const [count, setCount] = useState(initialCount);
	const [liked, setLiked] = useState(false);

	useEffect(() => {
		setLiked(localStorage.getItem(`liked:${slug}`) === "1");
	}, [slug]);

	async function like() {
		if (liked) return;
		// Optimistic: localStorage dedupe is best-effort for a personal site
		setLiked(true);
		setCount((current) => current + 1);
		localStorage.setItem(`liked:${slug}`, "1");
		try {
			const res = await fetch(`/api/posts/${slug}/like`, { method: "POST" });
			if (res.ok) {
				const data = (await res.json()) as { likes: number };
				setCount(data.likes);
			}
		} catch {
			// keep the optimistic count; the next page load reconciles
		}
	}

	return (
		<button
			type="button"
			onClick={like}
			disabled={liked}
			aria-label="Like this post"
			className={`inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-1 text-xs font-medium transition-colors dark:border-neutral-800 ${
				liked
					? "text-rose-500"
					: "text-neutral-500 hover:border-neutral-300 hover:text-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-700 dark:hover:text-neutral-200"
			}`}
		>
			<HeartIcon filled={liked} />
			{count}
		</button>
	);
}
