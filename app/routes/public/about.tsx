import { data, type MetaDescriptor } from "react-router";
import type { Route } from "./+types/about";
import { PostBody } from "~/components/post-body";
import { PreviewBanner } from "~/components/preview-banner";
import { ProjectGroups } from "~/components/project-groups";
import { ArrowUpRightIcon, SocialLinks } from "~/components/social-icons";
import { cloudflareContext } from "~/lib/context.server";
import { getAboutText, groupAboutEntries, listAboutEntries } from "~/lib/data/about.server";
import { getDb } from "~/lib/db.server";
import { ABOUT_SECTION_LABELS } from "~/lib/labels";
import { renderPostHtml } from "~/lib/editor/render.server";
import { findPublicLayoutData, usePublicLayoutData } from "~/lib/public-layout";
import { canonicalTags } from "~/lib/seo";
import { isAuthenticated } from "~/lib/session.server";
import type { AboutEntry, AboutSection } from "../../../database/schema";

export async function loader({ context, request }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const [about, entries] = await Promise.all([getAboutText(db), listAboutEntries(db)]);
	// The draft is shown only on request, only to the signed-in admin, and
	// only if there is one; everyone else gets the published intro
	const wantsPreview = new URL(request.url).searchParams.get("preview") === "draft";
	const preview = wantsPreview && about.draftJson !== null && (await isAuthenticated(request, env));
	const aboutHtml = await renderPostHtml({ contentJson: preview ? about.draftJson : about.aboutJson });
	return data(
		{
			// An intro that's only an empty paragraph renders nothing
			aboutHtml: aboutHtml.replace(/<p><\/p>/g, "").trim() ? aboutHtml : null,
			groups: groupAboutEntries(entries),
			preview,
		},
		// A draft preview must never be cached or indexed
		preview ? { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } } : undefined,
	);
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
	return loaderHeaders;
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
	const layout = findPublicLayoutData(matches);
	if (!layout) return [{ title: "About" }];
	const { settings, origin } = layout;
	const title = settings.displayName ? `About — ${settings.displayName}` : "About";
	const tags: MetaDescriptor[] = [
		{ title },
		{ name: "description", content: settings.bio },
		{ property: "og:title", content: title },
		{ property: "og:description", content: settings.bio },
		{ property: "og:type", content: "profile" },
		...canonicalTags(origin, "/about"),
	];
	if (loaderData?.preview) tags.push({ name: "robots", content: "noindex" });
	if (settings.avatarKey) {
		tags.push({ property: "og:image", content: `${origin}/images/${settings.avatarKey}` });
	}
	return tags;
}

/** Shown above Projects; the remaining sections follow them. */
const LEAD_SECTIONS: AboutSection[] = ["work", "education"];

function EntrySection({ label, entries }: { label: string; entries: AboutEntry[] }) {
	if (entries.length === 0) return null;
	return (
		<section className="mt-16">
			<h2 className="editorial-label text-sm text-neutral-400 dark:text-neutral-500">
				{label}
			</h2>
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
								<span className="ml-2 italic text-neutral-400">
									{entry.subtitle}
								</span>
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
	const { aboutHtml, groups, preview } = loaderData;
	const { settings, projects } = usePublicLayoutData();
	return (
		<main>
			{preview && (
				<PreviewBanner>
					Draft preview — only you can see this. The intro shows your saved draft; publish it from Admin →
					About.
				</PreviewBanner>
			)}
			{settings.avatarKey && (
				<img
					src={`/images/${settings.avatarKey}`}
					alt={settings.displayName}
					className="h-12 w-12 rounded-full object-cover"
				/>
			)}

			{aboutHtml && (
				<div className="mt-8">
					<PostBody html={aboutHtml} />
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

			{ABOUT_SECTION_LABELS.filter(({ key }) => LEAD_SECTIONS.includes(key)).map(
				({ key, label }) => (
					<EntrySection key={key} label={label} entries={groups[key]} />
				),
			)}

			{projects.length > 0 && (
				<section className="mt-16">
					<h2 className="editorial-label text-sm text-neutral-400 dark:text-neutral-500">
						Projects
					</h2>
					<ProjectGroups projects={projects} />
				</section>
			)}

			{ABOUT_SECTION_LABELS.filter(({ key }) => !LEAD_SECTIONS.includes(key)).map(
				({ key, label }) => (
					<EntrySection key={key} label={label} entries={groups[key]} />
				),
			)}
		</main>
	);
}
