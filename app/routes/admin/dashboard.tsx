import { Link } from "react-router";
import type { Route } from "./+types/dashboard";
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

export default function Dashboard({ loaderData }: Route.ComponentProps) {
	const { posts } = loaderData;
	return (
		<main>
			<div className="flex items-center justify-between">
				<h1 className="text-lg font-bold">Posts</h1>
				<Link to="/admin/posts/new" className={`${primaryButtonClass} px-3 py-1.5`}>
					New post
				</Link>
			</div>

			{posts.length === 0 ? (
				<p className="mt-8 text-sm text-neutral-400">
					No posts yet. Write your first one.
				</p>
			) : (
				<ul className="mt-6 divide-y divide-neutral-100 dark:divide-neutral-800">
					{posts.map((post) => (
						<li key={post.id}>
							<Link
								to={`/admin/posts/${post.id}/edit`}
								className="group flex items-center justify-between gap-4 py-3"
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
