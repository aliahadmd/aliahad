import { Link } from "react-router";
import type { Route } from "./+types/home";
import { ArrowUpRightIcon, SocialLinks } from "~/components/social-icons";
import { cloudflareContext } from "~/lib/context.server";
import { listRecentPublishedPosts } from "~/lib/data/posts.server";
import { listProjects } from "~/lib/data/projects.server";
import { getSettings } from "~/lib/data/settings.server";
import { getDb } from "~/lib/db.server";

export async function loader({ context, request }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const [settings, posts, projects] = await Promise.all([
		getSettings(db),
		listRecentPublishedPosts(db, 5),
		listProjects(db),
	]);
	return { settings, posts, projects, origin: new URL(request.url).origin };
}

export function meta({ loaderData }: Route.MetaArgs) {
	const name = loaderData?.settings.displayName || "Home";
	const bio = loaderData?.settings.bio ?? "";
	const tags = [
		{ title: name },
		{ name: "description", content: bio },
		{ property: "og:title", content: name },
		{ property: "og:description", content: bio },
		{ property: "og:type", content: "website" },
	];
	if (loaderData?.settings.avatarKey) {
		tags.push({
			property: "og:image",
			content: `${loaderData.origin}/images/${loaderData.settings.avatarKey}`,
		});
	}
	return tags;
}

export default function Home({ loaderData }: Route.ComponentProps) {
	const { settings, posts, projects } = loaderData;
	return (
		<main>
			{settings.avatarKey && (
				<img
					src={`/images/${settings.avatarKey}`}
					alt={settings.displayName}
					className="h-12 w-12 rounded-full object-cover"
				/>
			)}

			<h1 className="mt-8 text-[15px] font-bold">{settings.displayName || "Your Name"}</h1>
			{settings.bio && (
				<p className="mt-4 max-w-md text-[15px] font-semibold leading-relaxed text-neutral-700 dark:text-neutral-300">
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
						className="group inline-flex items-center gap-1 text-sm text-neutral-400 transition-colors hover:text-neutral-600 dark:text-neutral-500 dark:hover:text-neutral-300"
					>
						Writing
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
					<h2 className="text-sm font-normal text-neutral-400 dark:text-neutral-500">Projects</h2>
					<ul className="mt-5 space-y-3.5">
						{projects.map((project) => (
							<li key={project.id} className="text-[15px]">
								{project.url ? (
									<a
										href={project.url}
										target="_blank"
										rel="noreferrer"
										className="group inline-flex flex-wrap items-baseline gap-x-2"
									>
										<span className="inline-flex items-center gap-1 font-medium text-neutral-900 group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
											{project.name}
											<ArrowUpRightIcon className="h-3 w-3 text-neutral-400" />
										</span>
										{project.tagline && <span className="text-neutral-400">{project.tagline}</span>}
									</a>
								) : (
									<span className="inline-flex flex-wrap items-baseline gap-x-2">
										<span className="font-medium text-neutral-900 dark:text-neutral-100">{project.name}</span>
										{project.tagline && <span className="text-neutral-400">{project.tagline}</span>}
									</span>
								)}
							</li>
						))}
					</ul>
				</section>
			)}
		</main>
	);
}
