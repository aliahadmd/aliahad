import { Link, type MetaDescriptor } from "react-router";
import type { Route } from "./+types/home";
import { ProjectGroups } from "~/components/project-groups";
import { SocialLinks } from "~/components/social-icons";
import { cloudflareContext } from "~/lib/context.server";
import { listFeaturedPostSummaries, listPublishedPostSummaries } from "~/lib/data/posts.server";
import { getDb } from "~/lib/db.server";
import { findPublicLayoutData, usePublicLayoutData } from "~/lib/public-layout";
import { canonicalTags } from "~/lib/seo";
import { HOME_POST_LIMIT } from "~/lib/site";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
		const db = getDb(env);
	// Admin-picked posts lead the page; until any are featured, fall back to
	// the latest few so the home page never loses its writing section.
	const featured = await listFeaturedPostSummaries(db);
	if (featured.length > 0) {
		return { posts: featured, featured: true };
	}
	return { posts: await listPublishedPostSummaries(db, HOME_POST_LIMIT), featured: false };
}

export function meta({ matches }: Route.MetaArgs) {
	const layout = findPublicLayoutData(matches);
	if (!layout) return [];
	const { settings, origin } = layout;
	const name = settings.displayName || new URL(origin).hostname;
	const tags: MetaDescriptor[] = [
		{ title: name },
		{ name: "description", content: settings.bio },
		{ property: "og:title", content: name },
		{ property: "og:description", content: settings.bio },
		{ property: "og:type", content: "website" },
		...canonicalTags(origin, "/"),
	];
	if (settings.avatarKey) {
		tags.push({ property: "og:image", content: `${origin}/images/${settings.avatarKey}` });
	}
	return tags;
}

export default function Home({ loaderData }: Route.ComponentProps) {
		const { posts, featured } = loaderData;
	const { settings, projects, origin } = usePublicLayoutData();
	return (
		<main>
			{settings.avatarKey && (
				<img
					src={`/images/${settings.avatarKey}`}
					alt={settings.displayName}
					className="h-12 w-12 rounded-full object-cover"
				/>
			)}

			<h1 className="editorial-heading mt-8 text-[15px]">
				{settings.displayName || new URL(origin).hostname}
			</h1>
			{settings.bio && (
				<p className="mt-4 max-w-md text-[17px] font-normal italic leading-relaxed text-neutral-700 dark:text-neutral-300">
					{settings.bio}
				</p>
			)}

			<div className="mt-8">
				<SocialLinks
					xUrl={settings.xUrl}
					youtubeUrl={settings.youtubeUrl}
					githubUrl={settings.githubUrl}
					whatsappUrl={settings.whatsappUrl}
					facebookUrl={settings.facebookUrl}
					email={settings.email}
				/>
			</div>

			{posts.length > 0 && (
				<section className="mt-20">
					<Link
						to="/writing"
						className="editorial-label group inline-flex items-center gap-1 text-sm text-neutral-400 transition-colors hover:text-neutral-600 dark:text-neutral-500 dark:hover:text-neutral-300"
					>
												{featured ? "Featured writing" : "Writing"}
						<span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
							›
						</span>
					</Link>
					<ul className="mt-5 space-y-3.5">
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
			)}

			{projects.length > 0 && (
				<section className="mt-20">
					<h2 className="editorial-label text-sm text-neutral-400 dark:text-neutral-500">
						Projects
					</h2>
					<ProjectGroups projects={projects} />
				</section>
			)}
		</main>
	);
}
