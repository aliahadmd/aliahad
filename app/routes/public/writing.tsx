import { Link } from "react-router";
import type { Route } from "./+types/writing";
import { cloudflareContext } from "~/lib/context.server";
import { listPublishedPostSummaries } from "~/lib/data/posts.server";
import { getDb } from "~/lib/db.server";
import { findPublicLayoutData } from "~/lib/public-layout";
import { canonicalTags } from "~/lib/seo";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const posts = await listPublishedPostSummaries(db);

	const byYear = new Map<number, typeof posts>();
	for (const post of posts) {
		// UTC to match formatDate(); the Worker's local zone is not a contract
		const year = (post.publishedAt ?? post.createdAt).getUTCFullYear();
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

	return { groups };
}

export function meta({ matches }: Route.MetaArgs) {
	const layout = findPublicLayoutData(matches);
	const name = layout?.settings.displayName;
	const title = name ? `Writing — ${name}` : "Writing";
	return [
		{ title },
		{ name: "description", content: name ? `Writing by ${name}` : "Writing" },
		{ property: "og:title", content: title },
		{ property: "og:type", content: "website" },
		...(layout ? canonicalTags(layout.origin, "/writing") : []),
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
