import type { Route } from "./+types/about";
import { PostBody } from "~/components/post-body";
import { ArrowUpRightIcon, SocialLinks } from "~/components/social-icons";
import { cloudflareContext } from "~/lib/context.server";
import { groupAboutEntries, listAboutEntries } from "~/lib/data/about.server";
import { listProjects } from "~/lib/data/projects.server";
import { getSettings } from "~/lib/data/settings.server";
import { getDb } from "~/lib/db.server";
import type { AboutEntry, AboutSection } from "../../../database/schema";

export async function loader({ context, request }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const [settings, entries, projects] = await Promise.all([
		getSettings(db),
		listAboutEntries(db),
		listProjects(db),
	]);
	return {
		settings,
		groups: groupAboutEntries(entries),
		projects,
		origin: new URL(request.url).origin,
	};
}

export function meta({ loaderData }: Route.MetaArgs) {
	const name = loaderData?.settings.displayName;
	const title = name ? `About — ${name}` : "About";
	const tags = [
		{ title },
		{ name: "description", content: loaderData?.settings.bio ?? "" },
		{ property: "og:title", content: title },
		{ property: "og:description", content: loaderData?.settings.bio ?? "" },
		{ property: "og:type", content: "profile" },
	];
	if (loaderData?.settings.avatarKey) {
		tags.push({
			property: "og:image",
			content: `${loaderData.origin}/images/${loaderData.settings.avatarKey}`,
		});
	}
	return tags;
}

const SECTION_LABELS: { key: AboutSection; label: string }[] = [
	{ key: "work", label: "Work" },
	{ key: "education", label: "Education" },
	{ key: "skills", label: "Skills" },
	{ key: "awards", label: "Awards & Certifications" },
	{ key: "languages", label: "Languages" },
];

function EntrySection({ label, entries }: { label: string; entries: AboutEntry[] }) {
	if (entries.length === 0) return null;
	return (
		<section className="mt-16">
			<h2 className="text-sm text-neutral-400 dark:text-neutral-500">{label}</h2>
			<ul className="mt-5 space-y-3.5">
				{entries.map((entry) => (
					<li key={entry.id} className="flex items-baseline justify-between gap-4">
						<div className="min-w-0 text-[15px]">
							{entry.url ? (
								<a
									href={entry.url}
									target="_blank"
									rel="noreferrer"
									className="inline-flex items-center gap-1 font-medium text-neutral-900 transition-colors hover:text-neutral-500 dark:text-neutral-100 dark:hover:text-neutral-400"
								>
									{entry.title}
									<ArrowUpRightIcon className="h-3 w-3 text-neutral-400" />
								</a>
							) : (
								<span className="font-medium text-neutral-900 dark:text-neutral-100">
									{entry.title}
								</span>
							)}
							{entry.subtitle && (
								<span className="ml-2 text-neutral-400">{entry.subtitle}</span>
							)}
						</div>
						{entry.period && (
							<span className="shrink-0 font-mono text-xs text-neutral-400 dark:text-neutral-500">
								{entry.period}
							</span>
						)}
					</li>
				))}
			</ul>
		</section>
	);
}

export default function About({ loaderData }: Route.ComponentProps) {
	const { settings, groups, projects } = loaderData;
	return (
		<main>
			{settings.avatarKey && (
				<img
					src={`/images/${settings.avatarKey}`}
					alt={settings.displayName}
					className="h-12 w-12 rounded-full object-cover"
				/>
			)}

			{settings.about && (
				<div className="mt-8">
					<PostBody content={settings.about} />
				</div>
			)}

			<div className="mt-10">
				<SocialLinks
					xUrl={settings.xUrl}
					youtubeUrl={settings.youtubeUrl}
					githubUrl={settings.githubUrl}
					whatsappUrl={settings.whatsappUrl}
					facebookUrl={settings.facebookUrl}
					email={settings.email}
				/>
			</div>

			<EntrySection label="Work" entries={groups.work} />
			<EntrySection label="Education" entries={groups.education} />

			{projects.length > 0 && (
				<section className="mt-16">
					<h2 className="text-sm text-neutral-400 dark:text-neutral-500">Projects</h2>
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
										{project.tagline && (
											<span className="text-neutral-400">{project.tagline}</span>
										)}
									</a>
								) : (
									<span className="inline-flex flex-wrap items-baseline gap-x-2">
										<span className="font-medium text-neutral-900 dark:text-neutral-100">
											{project.name}
										</span>
										{project.tagline && (
											<span className="text-neutral-400">{project.tagline}</span>
										)}
									</span>
								)}
							</li>
						))}
					</ul>
				</section>
			)}

			{SECTION_LABELS.filter(({ key }) => key !== "work" && key !== "education").map(
				({ key, label }) => (
					<EntrySection key={key} label={label} entries={groups[key]} />
				),
			)}
		</main>
	);
}
