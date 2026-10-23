import { data, Link, type MetaDescriptor } from "react-router";
import type { Route } from "./+types/project";
import { PostBody } from "~/components/post-body";
import { ArrowUpRightIcon } from "~/components/social-icons";
import { cloudflareContext } from "~/lib/context.server";
import { getProjectBySlug, getPublishedProject } from "~/lib/data/projects.server";
import { getDb } from "~/lib/db.server";
import { renderPostHtml } from "~/lib/editor/render.server";
import { formatDate } from "~/lib/format";
import { PROJECT_ACTION_LABELS } from "~/lib/labels";
import {
	AVAILABILITY_LABELS,
	formatPrice,
	hasPricing,
	PLATFORM_LABELS,
	PRICED_MODELS,
	productDetails,
	workDetails,
} from "~/lib/project-details";
import { projectGroup, projectPath } from "~/lib/project-groups";
import { findPublicLayoutData, usePublicLayoutData } from "~/lib/public-layout";
import { canonicalTags } from "~/lib/seo";
import { isAuthenticated } from "~/lib/session.server";
import { primaryButtonClass } from "~/lib/styles";
import type { ProjectKind, ProjectSummary } from "../../../database/schema";

/** One module serves /products/:slug and /work/:slug (see app/routes.ts). */
function kindFromUrl(url: string): ProjectKind {
	return new URL(url).pathname.startsWith(projectGroup("product").path) ? "product" : "work";
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const kind = kindFromUrl(request.url);
	// Drafts are visible to the signed-in admin only (the editor's "Preview");
	// the session is checked only when no published project matches
	const project =
		(await getPublishedProject(db, kind, params.slug)) ??
		((await isAuthenticated(request, env)) ? await getProjectBySlug(db, kind, params.slug) : null);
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

/** schema.org description for search engines (SoftwareApplication / CreativeWork). */
function structuredData(project: DetailProject, url: string, image: string | null, author: string) {
	const base = {
		"@context": "https://schema.org",
		name: project.name,
		description: project.tagline || undefined,
		url,
		image: image ?? undefined,
		keywords: project.tags.length > 0 ? project.tags.join(", ") : undefined,
		author: author ? { "@type": "Person", name: author } : undefined,
	};
	if (project.kind === "work") {
		return { ...base, "@type": "CreativeWork" };
	}
	const details = productDetails(project.details);
	const known = hasPricing(project.details);
	const free = known && (details.pricingModel === "free" || details.pricingModel === "open-source");
	const priced = known && PRICED_MODELS.has(details.pricingModel) && details.priceCents !== null;
	return {
		...base,
		"@type": "SoftwareApplication",
		applicationCategory: "BusinessApplication",
		operatingSystem:
			details.platforms.length > 0
				? details.platforms.map((platform) => PLATFORM_LABELS[platform]).join(", ")
				: undefined,
		softwareVersion: details.version ?? undefined,
		datePublished: details.releaseDate ?? undefined,
		// "Contact for pricing" publishes no offer rather than a made-up price
		offers:
			free || priced
				? {
						"@type": "Offer",
						price: free ? "0" : ((details.priceCents ?? 0) / 100).toFixed(2),
						priceCurrency: details.currency,
						availability:
							details.availability === "coming-soon"
								? "https://schema.org/PreOrder"
								: "https://schema.org/InStock",
						url,
					}
				: undefined,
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
		{ property: "og:type", content: project.kind === "product" ? "product" : "website" },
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

const factLabelClass = "font-mono text-[11px] uppercase tracking-wide text-neutral-400 dark:text-neutral-500";

function Facts({ project }: { project: DetailProject }) {
	const facts: { label: string; value: string }[] = [];
	if (project.kind === "product") {
		const details = productDetails(project.details);
		if (details.platforms.length > 0) {
			facts.push({
				label: "Platforms",
				value: details.platforms.map((platform) => PLATFORM_LABELS[platform]).join(", "),
			});
		}
		if (details.version) facts.push({ label: "Version", value: details.version });
		if (details.releaseDate) {
			facts.push({ label: "Released", value: formatDate(new Date(`${details.releaseDate}T00:00:00Z`)) });
		}
	} else {
		const details = workDetails(project.details);
		if (details.role) facts.push({ label: "Role", value: details.role });
		if (details.client) facts.push({ label: "Client", value: details.client });
		if (details.period) facts.push({ label: "Period", value: details.period });
	}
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

const secondaryButtonClass =
	"inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-900";

/** Main button, "Contact to buy", and (in the header) the secondary links. */
function Actions({ project, withLinks = true }: { project: DetailProject; withLinks?: boolean }) {
	const details = project.kind === "product" ? productDetails(project.details) : null;
	const inquiries = details?.acceptsInquiries ?? false;
	const primary =
		project.url && project.action
			? { label: PROJECT_ACTION_LABELS[project.action], href: project.url }
			: null;
	const links = withLinks ? project.links : [];
	if (!primary && !inquiries && links.length === 0) return null;
	const contactHref = `/contact?product=${encodeURIComponent(project.slug)}`;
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
			{inquiries && (
				<Link
					to={contactHref}
					className={primary ? secondaryButtonClass : `${primaryButtonClass} px-4 py-2`}
				>
					{details?.pricingModel === "contact" ? "Contact to buy" : "Team & enterprise"}
				</Link>
			)}
			{links.map((link) => (
				<a
					key={link.url}
					href={link.url}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1 px-1 font-mono text-xs text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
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
			className={`mt-10 grid gap-px overflow-hidden rounded-lg border border-neutral-100 bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-800 ${
				HIGHLIGHT_COLUMNS[project.highlights.length] ?? "grid-cols-2"
			}`}
		>
			{project.highlights.map((highlight) => (
				<div key={highlight.label} className="flex flex-col-reverse bg-white px-4 py-4 dark:bg-neutral-950">
					<dt className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{highlight.label}</dt>
					<dd className="editorial-heading text-xl text-neutral-900 dark:text-neutral-100">
						{highlight.value}
					</dd>
				</div>
			))}
		</dl>
	);
}

/**
 * Products repeat their buttons after the body, so a reader who scrolled
 * through the whole page doesn't have to scroll back up to act.
 */
function ClosingActions({ project }: { project: DetailProject }) {
	if (project.kind !== "product") return null;
	const details = productDetails(project.details);
	const hasButton = (project.url && project.action) || details.acceptsInquiries;
	if (!hasButton) return null;
	return (
		<aside className="mt-14 flex flex-col gap-4 rounded-xl border border-neutral-100 p-6 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-800">
			<div>
				<p className="editorial-heading text-lg text-neutral-900 dark:text-neutral-100">{project.name}</p>
				{hasPricing(project.details) && (
					<p className="mt-1 font-mono text-xs text-neutral-500 dark:text-neutral-400">{formatPrice(details)}</p>
				)}
			</div>
			<Actions project={project} withLinks={false} />
		</aside>
	);
}

/** Previous/next published item of the same kind, in the archive's manual order. */
function useNeighbours(project: DetailProject) {
	const { projects } = usePublicLayoutData();
	const siblings = projects.filter((candidate) => candidate.kind === project.kind);
	const index = siblings.findIndex((candidate) => candidate.id === project.id);
	const at = (offset: number): ProjectSummary | null =>
		index < 0 ? null : (siblings[index + offset] ?? null);
	return { previous: at(-1), next: at(1) };
}

export default function ProjectPage({ loaderData }: Route.ComponentProps) {
	const { project, html, preview } = loaderData;
	const group = projectGroup(project.kind);
	const details = project.kind === "product" ? productDetails(project.details) : null;
	const { previous, next } = useNeighbours(project);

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
				<header>
					{details && (
						<div className="flex flex-wrap items-center gap-2">
							{hasPricing(project.details) && (
								<span className="rounded-full bg-neutral-100 px-2.5 py-0.5 font-mono text-xs text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
									{formatPrice(details)}
								</span>
							)}
							{details.availability !== "available" && (
								<span className="rounded-full bg-orange-50 px-2.5 py-0.5 font-mono text-xs text-orange-700 dark:bg-orange-950 dark:text-orange-300">
									{AVAILABILITY_LABELS[details.availability]}
								</span>
							)}
						</div>
					)}
					<h1 className="editorial-heading mt-3 text-3xl md:text-4xl">{project.name}</h1>
					{project.tagline && (
						<p className="mt-3 text-[17px] italic text-neutral-500 dark:text-neutral-400">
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
						className="mt-10 w-full rounded-lg border border-neutral-100 dark:border-neutral-800"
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
								className="rounded-full border border-neutral-200 px-2.5 py-0.5 font-mono text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400"
							>
								{tag}
							</li>
						))}
					</ul>
				)}

				<ClosingActions project={project} />
			</article>

			{(previous || next) && (
				<nav
					aria-label={`More ${group.label.toLowerCase()}`}
					className="mt-20 grid grid-cols-2 gap-6 border-t border-neutral-100 pt-8 dark:border-neutral-800"
				>
					<div>
						{previous && (
							<Link to={projectPath(previous)} className="group block">
								<span className={factLabelClass}>← Previous</span>
								<span className="mt-1 block text-[15px] font-medium text-neutral-900 group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
									{previous.name}
								</span>
							</Link>
						)}
					</div>
					<div className="text-right">
						{next && (
							<Link to={projectPath(next)} className="group block">
								<span className={factLabelClass}>Next →</span>
								<span className="mt-1 block text-[15px] font-medium text-neutral-900 group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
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
