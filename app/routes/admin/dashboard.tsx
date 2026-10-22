import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/dashboard";
import type { Post } from "../../../database/schema";
import { apiRequest } from "~/lib/api-client";
import { cloudflareContext } from "~/lib/context.server";
import { listAllPosts } from "~/lib/data/posts.server";
import { getDb } from "~/lib/db.server";
import { formatDate } from "~/lib/format";
import { primaryButtonClass } from "~/lib/styles";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const posts = await listAllPosts(getDb(env));
	return { posts };
}

export function meta() {
	return [{ title: "Posts — Admin" }];
}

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

export default function Dashboard({ loaderData }: Route.ComponentProps) {
	const { posts } = loaderData;
	const revalidator = useRevalidator();
	const [pendingId, setPendingId] = useState<number | null>(null);
	const [error, setError] = useState<string | null>(null);

	async function toggleFeatured(post: Post) {
		setPendingId(post.id);
		setError(null);
		const result = await apiRequest(`/api/admin/posts/${post.id}/featured`, {
			method: "PUT",
			json: { featured: !post.featured },
		});
		setPendingId(null);
		if (!result.ok) {
			setError(`Failed to update "${post.title}": ${result.error}`);
			return;
		}
		revalidator.revalidate();
	}

	return (
		<main>
			<div className="flex items-center justify-between">
				<h1 className="text-lg font-bold">Posts</h1>
				<Link to="/admin/posts/new" className={`${primaryButtonClass} px-3 py-1.5`}>
					New post
				</Link>
			</div>
			<p className="mt-2 text-xs text-neutral-400">
				Star a post to feature it on the home page (published posts only).
			</p>

			{error && (
				<p
					role="alert"
					className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400"
				>
					{error}
				</p>
			)}

			{posts.length === 0 ? (
				<p className="mt-8 text-sm text-neutral-400">
					No posts yet. Write your first one.
				</p>
			) : (
				<ul className="mt-6 divide-y divide-neutral-100 dark:divide-neutral-800">
					{posts.map((post) => (
						<li key={post.id} className="flex items-center gap-3">
							<button
								type="button"
								onClick={() => toggleFeatured(post)}
								disabled={pendingId === post.id}
								aria-pressed={post.featured}
								aria-label={post.featured ? `Unfeature "${post.title}"` : `Feature "${post.title}"`}
								title={post.featured ? "Featured on the home page" : "Feature on the home page"}
								className={`shrink-0 rounded p-1 transition-colors disabled:opacity-50 ${
									post.featured
										? "text-amber-500 hover:text-amber-600 dark:text-amber-400 dark:hover:text-amber-300"
										: "text-neutral-300 hover:text-neutral-500 dark:text-neutral-700 dark:hover:text-neutral-500"
								}`}
							>
								<StarIcon filled={post.featured} />
							</button>
							<Link
								to={`/admin/posts/${post.id}/edit`}
								className="group flex min-w-0 flex-1 items-center justify-between gap-4 py-3"
							>
								<div className="min-w-0">
									<p className="truncate text-sm font-medium text-neutral-900 group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
										{post.title}
									</p>
									<p className="mt-0.5 text-xs text-neutral-400">
										Updated {formatDate(post.updatedAt)} · ♥ {post.likesCount}
									</p>
								</div>
								<span
									className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
										post.status === "published"
											? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
											: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
									}`}
								>
									{post.status}
								</span>
							</Link>
						</li>
					))}
				</ul>
			)}
		</main>
	);
}
