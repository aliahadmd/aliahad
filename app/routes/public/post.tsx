import { data, Link, type MetaDescriptor } from "react-router";
import type { Route } from "./+types/post";
import { LikeButton } from "~/components/like-button";
import { PostBody } from "~/components/post-body";
import { cloudflareContext } from "~/lib/context.server";
import { getPublishedPostBySlug, getReadNextPosts } from "~/lib/data/posts.server";
import { getSettings } from "~/lib/data/settings.server";
import { getDb } from "~/lib/db.server";
import { formatDate } from "~/lib/format";

export async function loader({ context, params, request }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const [settings, post] = await Promise.all([
		getSettings(db),
		getPublishedPostBySlug(db, params.slug),
	]);
	if (!post) {
		throw data("Not found", { status: 404 });
	}
	const readNext = await getReadNextPosts(db, post.slug, 3);
	return { settings, post, readNext, origin: new URL(request.url).origin };
}

export function meta({ loaderData }: Route.MetaArgs) {
	if (!loaderData) {
		return [{ title: "Not found" }];
	}
	const { settings, post, origin } = loaderData;
	const title = settings.displayName ? `${post.title} — ${settings.displayName}` : post.title;
	const description = post.excerpt ?? settings.bio;
	const tags: MetaDescriptor[] = [
		{ title },
		{ name: "description", content: description },
		{ property: "og:title", content: post.title },
		{ property: "og:description", content: description },
		{ property: "og:type", content: "article" },
	];
	if (post.publishedAt) {
		tags.push({ property: "article:published_time", content: post.publishedAt.toISOString() });
	}
	if (settings.avatarKey) {
		tags.push({ property: "og:image", content: `${origin}/images/${settings.avatarKey}` });
	}
	return tags;
}

export default function Post({ loaderData }: Route.ComponentProps) {
	const { settings, post, readNext } = loaderData;
	const published = post.publishedAt ?? post.createdAt;
	return (
		<main>
			<nav className="text-sm text-neutral-400">
				<Link
					to="/"
					className="text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
				>
					{settings.displayName || "Home"}
				</Link>
				<span className="mx-2">/</span>
				<Link
					to="/writing"
					className="text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
				>
					Writing
				</Link>
			</nav>

			<article className="mt-12">
				<p className="text-sm text-neutral-400">{formatDate(published)}</p>
				<h1 className="mt-2 text-2xl font-bold tracking-tight md:text-[28px]">{post.title}</h1>
				<div className="mt-4">
					<LikeButton slug={post.slug} initialCount={post.likesCount} />
				</div>
				<div className="mt-10">
					<PostBody content={post.content} />
				</div>
			</article>

			{readNext.length > 0 && (
				<aside className="mt-20 border-t border-neutral-100 pt-8 dark:border-neutral-800">
					<span aria-hidden="true" className="block h-0.5 w-4 bg-orange-500" />
					<h2 className="mt-4 text-sm text-neutral-400 dark:text-neutral-500">Read next</h2>
					<ul className="mt-4 space-y-3.5">
						{readNext.map((next) => (
							<li key={next.id}>
								<Link
									to={`/writing/${next.slug}`}
									className="text-[15px] font-medium text-neutral-900 hover:text-neutral-500 dark:text-neutral-100 dark:hover:text-neutral-400"
								>
									{next.title}
								</Link>
							</li>
						))}
					</ul>
				</aside>
			)}
		</main>
	);
}
