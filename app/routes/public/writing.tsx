import { Link } from "react-router";
import type { Route } from "./+types/writing";
import { cloudflareContext } from "~/lib/context.server";
import { listPublishedPosts } from "~/lib/data/posts.server";
import { getSettings } from "~/lib/data/settings.server";
import { getDb } from "~/lib/db.server";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const [settings, posts] = await Promise.all([getSettings(db), listPublishedPosts(db)]);

	const byYear = new Map<number, typeof posts>();
	for (const post of posts) {
		const year = (post.publishedAt ?? post.createdAt).getFullYear();
		const group = byYear.get(year);
		if (group) {
			group.push(post);
		} else {
			byYear.set(year, [post]);
		}
	}
	const groups = [...byYear.entries()]
		.sort((a, b) => b[0] - a[0])
		.map(([year, yearPosts]) => ({ year, posts: yearPosts }));

	return { settings, groups };
}

export function meta({ loaderData }: Route.MetaArgs) {
	const name = loaderData?.settings.displayName;
	const title = name ? `Writing — ${name}` : "Writing";
	return [
		{ title },
		{ name: "description", content: `Writing by ${name ?? "me"}` },
		{ property: "og:title", content: title },
		{ property: "og:type", content: "website" },
	];
}

export default function Writing({ loaderData }: Route.ComponentProps) {
	const { groups } = loaderData;
	return (
		<main>
			<div className="flex items-baseline justify-between gap-4">
				<h1 className="editorial-heading text-3xl">Writing</h1>
				<a
					href="/feed.xml"
					className="font-mono text-xs text-neutral-400 hover:text-neutral-700 dark:text-neutral-500 dark:hover:text-neutral-200"
				>
					RSS
				</a>
			</div>

			{groups.length === 0 && <p className="mt-10 text-neutral-400">Nothing here yet.</p>}

			{groups.map(({ year, posts }) => (
				<section key={year} className="mt-12">
					<h2 className="editorial-label text-sm text-neutral-400 dark:text-neutral-500">
						{year}
					</h2>
					<ul className="mt-4 space-y-3.5">
						{posts.map((post) => (
							<li key={post.id}>
								<Link
									to={`/writing/${post.slug}`}
									className="text-[15px] font-medium text-neutral-900 hover:text-neutral-500 dark:text-neutral-100 dark:hover:text-neutral-400"
								>
									{post.title}
								</Link>
							</li>
						))}
					</ul>
				</section>
			))}
		</main>
	);
}
