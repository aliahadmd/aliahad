import { data, Link, type MetaDescriptor } from "react-router";
import type { Route } from "./+types/project";
import { PostBody } from "~/components/post-body";
import { PreviewBanner } from "~/components/preview-banner";
import { ArrowUpRightIcon } from "~/components/social-icons";
import { cloudflareContext } from "~/lib/context.server";
import { getProjectBySlug, getPublishedProject } from "~/lib/data/projects.server";
import { getDb } from "~/lib/db.server";
import { renderPostHtml } from "~/lib/editor/render.server";
import { PROJECT_ACTION_LABELS } from "~/lib/labels";
import { projectDetails } from "~/lib/project-details";
import { projectPath } from "~/lib/project-groups";
import { findPublicLayoutData, usePublicLayoutData } from "~/lib/public-layout";
import { canonicalTags } from "~/lib/seo";
import { isAuthenticated } from "~/lib/session.server";
import { primaryButtonClass } from "~/lib/styles";
import type { ProjectSummary } from "../../../database/schema";

export async function loader({ context, params, request }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	// Drafts are visible to the signed-in admin only (the editor's "Preview");
	// the session is checked only when no published project matches
	const project =
		(await getPublishedProject(db, params.slug)) ??
		((await isAuthenticated(request, env)) ? await getProjectBySlug(db, params.slug) : null);
	if (!project) {
		throw data("Not found", { status: 404 });
	}
	const preview = project.status !== "published";
	// Rendered here like posts; neither the document nor its markdown export
	// is sent in the page payload
	const { content: _markdownExport, contentJson, ...meta } = project;
	const html = await renderPostHtml({ contentJson });
	// A body that's only an empty paragraph renders nothing
	return data(
		{ project: meta, html: html.replace(/<p><\/p>/g, "").trim() ? html : null, preview },
		// A draft preview must never be cached or indexed
		preview ? { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } } : undefined,
	);
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
	return loaderHeaders;
}

type DetailProject = Route.ComponentProps["loaderData"]["project"];

/** schema.org description for search engines (CreativeWork). */
function structuredData(project: DetailProject, url: string, image: string | null, author: string) {
	return {
		"@context": "https://schema.org",
		"@type": "CreativeWork",
		name: project.name,
		description: project.tagline || undefined,
		url,
		image: image ?? undefined,
		keywords: project.tags.length > 0 ? project.tags.join(", ") : undefined,
		author: author ? { "@type": "Person", name: author } : undefined,
	};
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
	const layout = findPublicLayoutData(matches);
	if (!loaderData || !layout) {
		return [{ title: "Not found" }];
	}
	const { project } = loaderData;
	const { settings, origin } = layout;
	const path = projectPath(project);
	const url = new URL(path, origin).href;
	const title = settings.displayName ? `${project.name} — ${settings.displayName}` : project.name;
	const description = project.tagline || settings.bio;
	const imageKey = project.coverKey ?? settings.avatarKey;
	const image = imageKey ? `${origin}/images/${imageKey}` : null;
	const tags: MetaDescriptor[] = [
		{ title },
		{ name: "description", content: description },
		{ property: "og:title", content: project.name },
		{ property: "og:description", content: description },
		{ property: "og:type", content: "website" },
		...canonicalTags(origin, path),
		{ "script:ld+json": structuredData(project, url, image, settings.displayName) },
	];
	if (loaderData.preview) tags.push({ name: "robots", content: "noindex" });
	if (image) {
		tags.push({ property: "og:image", content: image });
		if (project.coverKey) tags.push({ name: "twitter:card", content: "summary_large_image" });
	}
	return tags;
}

const factLabelClass = "font-mono text-[11px] uppercase tracking-wide text-meta";

function Facts({ project }: { project: DetailProject }) {
	const facts: { label: string; value: string }[] = [];
	const details = projectDetails(project.details);
	if (details.role) facts.push({ label: "Role", value: details.role });
	if (details.client) facts.push({ label: "Client", value: details.client });
	if (details.period) facts.push({ label: "Period", value: details.period });
	if (facts.length === 0) return null;
	return (
		<dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
			{facts.map((fact) => (
				<div key={fact.label}>
					<dt className={factLabelClass}>{fact.label}</dt>
					<dd className="mt-1 text-sm text-neutral-800 dark:text-neutral-200">{fact.value}</dd>
				</div>
			))}
		</dl>
	);
}

/** Main button and secondary links in the header. */
function Actions({ project }: { project: DetailProject }) {
	const primary =
		project.url && project.action
			? { label: PROJECT_ACTION_LABELS[project.action], href: project.url }
			: null;
	const links = project.links;
	if (!primary && links.length === 0) return null;
	return (
		<div className="flex flex-wrap items-center gap-3">
			{primary && (
				<a
					href={primary.href}
					target="_blank"
					rel="noreferrer"
					className={`${primaryButtonClass} inline-flex items-center gap-1.5 px-4 py-2`}
				>
					{primary.label}
					<ArrowUpRightIcon className="h-3.5 w-3.5" />
				</a>
			)}
			{links.map((link) => (
				<a
					key={link.url}
					href={link.url}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1 px-1 font-mono text-[11px] text-meta transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
				>
					{link.label}
					<ArrowUpRightIcon className="h-3 w-3" />
				</a>
			))}
		</div>
	);
}

/** Every cell filled: one row on wide screens, 2 × 2 for four on phones. */
const HIGHLIGHT_COLUMNS: Record<number, string> = {
	1: "grid-cols-1",
	2: "grid-cols-2",
	3: "grid-cols-1 sm:grid-cols-3",
	4: "grid-cols-2 sm:grid-cols-4",
};

function Highlights({ project }: { project: DetailProject }) {
	if (project.highlights.length === 0) return null;
	return (
		<dl
			className={`mt-10 grid gap-px overflow-hidden rounded-lg border border-neutral-200 bg-neutral-200 dark:border-neutral-800 dark:bg-neutral-800 ${
				HIGHLIGHT_COLUMNS[project.highlights.length] ?? "grid-cols-2"
			}`}
		>
			{project.highlights.map((highlight) => (
				<div key={highlight.label} className="flex flex-col-reverse bg-page px-4 py-4">
					<dt className="mt-1 text-xs text-meta dark:text-neutral-400">{highlight.label}</dt>
					<dd className="editorial-heading text-xl text-neutral-900 dark:text-neutral-100">
						{highlight.value}
					</dd>
				</div>
			))}
		</dl>
	);
}

/** Previous/next published project, in the archive's manual order. */
function useNeighbours(project: DetailProject) {
	const { projects } = usePublicLayoutData();
	const index = projects.findIndex((candidate) => candidate.id === project.id);
	const at = (offset: number): ProjectSummary | null =>
		index < 0 ? null : (projects[index + offset] ?? null);
	return { previous: at(-1), next: at(1) };
}

export default function ProjectPage({ loaderData }: Route.ComponentProps) {
	const { project, html, preview } = loaderData;
	const { previous, next } = useNeighbours(project);

	return (
		<main>
			{preview && <PreviewBanner />}
			<article>
				<header>
					<h1 className="editorial-heading mt-3 text-3xl md:text-4xl">{project.name}</h1>
					{project.tagline && (
						<p className="mt-3 text-[17px] italic text-secondary">
							{project.tagline}
						</p>
					)}
					<div className="mt-8">
						<Actions project={project} />
					</div>
					<Facts project={project} />
					<Highlights project={project} />
				</header>

				{project.coverKey && (
					<img
						src={`/images/${project.coverKey}`}
						alt=""
						fetchPriority="high"
						className="mt-10 w-full rounded-lg border border-neutral-200 dark:border-neutral-800"
					/>
				)}

				{html && (
					<div className="mt-10">
						<PostBody html={html} />
					</div>
				)}

				{project.tags.length > 0 && (
					<ul className="mt-12 flex flex-wrap gap-2" aria-label="Tags">
						{project.tags.map((tag) => (
							<li
								key={tag}
								className="rounded-full border border-neutral-300 px-2.5 py-0.5 font-mono text-[11px] text-meta dark:border-neutral-800 dark:text-neutral-400"
							>
								{tag}
							</li>
						))}
					</ul>
				)}
			</article>

			{(previous || next) && (
				<nav
					aria-label="More projects"
					className="mt-20 grid grid-cols-2 gap-6 border-t border-neutral-200 pt-8 dark:border-neutral-800"
				>
					<div>
						{previous && (
							<Link to={projectPath(previous)} className="group block">
								<span className={factLabelClass}>← Previous</span>
								<span className="mt-1 block text-base font-medium text-neutral-900 group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
									{previous.name}
								</span>
							</Link>
						)}
					</div>
					<div className="text-right">
						{next && (
							<Link to={projectPath(next)} className="group block">
								<span className={factLabelClass}>Next →</span>
								<span className="mt-1 block text-base font-medium text-neutral-900 group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
									{next.name}
								</span>
							</Link>
						)}
					</div>
				</nav>
			)}
		</main>
	);
}
