import { data, Link, type MetaDescriptor } from "react-router";
import type { Route } from "./+types/post";
import { LikeButton } from "~/components/like-button";
import { PostBody } from "~/components/post-body";
import { cloudflareContext } from "~/lib/context.server";
import { getPostBySlug, getPublishedPostBySlug, getReadNextPosts } from "~/lib/data/posts.server";
import { getDb } from "~/lib/db.server";
import { formatDate } from "~/lib/format";
import { renderPostHtml } from "~/lib/editor/render.server";
import { findPublicLayoutData } from "~/lib/public-layout";
import { canonicalTags } from "~/lib/seo";
import { isAuthenticated } from "~/lib/session.server";
import { READ_NEXT_LIMIT } from "~/lib/site";

export async function loader({ context, params, request }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const [published, readNext] = await Promise.all([
		getPublishedPostBySlug(db, params.slug),
		getReadNextPosts(db, params.slug, READ_NEXT_LIMIT),
	]);
	// Drafts are visible to the signed-in admin only (the editor's "Preview")
	const post =
		published ?? ((await isAuthenticated(request, env)) ? await getPostBySlug(db, params.slug) : null);
	if (!post) {
		throw data("Not found", { status: 404 });
	}
	const preview = post.status !== "published";
	// The document is rendered here (nothing renders in the browser); neither
	// it nor the markdown export is sent in the page payload.
	const { content: _markdownExport, contentJson, ...meta } = post;
	return data(
		{ post: meta, html: await renderPostHtml({ contentJson }), readNext, preview },
		// A draft preview must never be cached or indexed
		preview ? { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } } : undefined,
	);
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
	return loaderHeaders;
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
	const layout = findPublicLayoutData(matches);
	if (!loaderData || !layout) {
		return [{ title: "Not found" }];
	}
	const { post } = loaderData;
	const { settings, origin } = layout;
	const title = settings.displayName ? `${post.title} — ${settings.displayName}` : post.title;
	const description = post.excerpt ?? settings.bio;
	const tags: MetaDescriptor[] = [
		{ title },
		{ name: "description", content: description },
		{ property: "og:title", content: post.title },
		{ property: "og:description", content: description },
		{ property: "og:type", content: "article" },
		...canonicalTags(origin, `/writing/${encodeURIComponent(post.slug)}`),
	];
	if (loaderData.preview) tags.push({ name: "robots", content: "noindex" });
	if (post.publishedAt) {
		tags.push({ property: "article:published_time", content: post.publishedAt.toISOString() });
	}
	if (settings.avatarKey) {
		tags.push({ property: "og:image", content: `${origin}/images/${settings.avatarKey}` });
	}
	return tags;
}

export default function Post({ loaderData }: Route.ComponentProps) {
	const { post, html, readNext, preview } = loaderData;
	const published = post.publishedAt ?? post.createdAt;
	return (
		<main>
			{preview && (
				<p
					role="status"
					className="mb-8 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
				>
					Draft preview — only you can see this page. It shows the last saved version.
				</p>
			)}
			<article>
				<p className="text-sm text-neutral-400">{formatDate(published)}</p>
				<h1 className="editorial-heading mt-2 text-2xl md:text-[28px]">{post.title}</h1>
				{/* Likes only count on published posts */}
				{!preview && (
					<div className="mt-4">
						<LikeButton slug={post.slug} initialCount={post.likesCount} />
					</div>
				)}
				<div className="mt-10">
					<PostBody html={html} />
				</div>
			</article>

			{readNext.length > 0 && (
				<aside className="mt-20 border-t border-neutral-100 pt-8 dark:border-neutral-800">
					<span aria-hidden="true" className="block h-0.5 w-4 bg-orange-500" />
					<h2 className="editorial-label mt-4 text-sm text-neutral-400 dark:text-neutral-500">
						Read next
					</h2>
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
