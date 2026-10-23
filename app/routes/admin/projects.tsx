import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/projects";
import type { ProjectSummary } from "../../../database/schema";
import { FeaturedStarButton } from "~/components/featured-star-button";
import { apiRequest } from "~/lib/api-client";
import { cloudflareContext } from "~/lib/context.server";
import { listAllProjects } from "~/lib/data/projects.server";
import { getDb } from "~/lib/db.server";
import { PROJECT_GROUPS } from "~/lib/labels";
import { formatPriceShort, hasPricing, productDetails, workDetails } from "~/lib/project-details";
import { primaryButtonClass } from "~/lib/styles";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const projects = await listAllProjects(getDb(env));
	return { projects };
}

export function meta() {
	return [{ title: "Projects — Admin" }];
}

/** Second line of a row: status plus the type's key fact. */
function rowDetails(project: ProjectSummary): string {
	const parts: string[] = [project.status === "draft" ? "Draft" : "Published"];
	if (project.kind === "product") {
		const details = productDetails(project.details);
		parts.push(hasPricing(project.details) ? formatPriceShort(details) : "Pricing not set");
		if (details.acceptsInquiries) parts.push("Inquiries on");
	} else {
		const { role, period } = workDetails(project.details);
		if (role) parts.push(role);
		if (period) parts.push(period);
	}
	return parts.join(" · ");
}

const rowButtonClass =
	"rounded px-1.5 py-0.5 text-neutral-400 hover:text-neutral-900 disabled:opacity-30 dark:hover:text-neutral-100";

export default function Projects({ loaderData }: Route.ComponentProps) {
	const { projects } = loaderData;
	const revalidator = useRevalidator();
	// Errors from row actions (star/move) that have no form to show them in
	const [listError, setListError] = useState<string | null>(null);

	async function request(path: string, method: string, json?: unknown): Promise<string | undefined> {
		const result = await apiRequest(path, { method, json });
		if (!result.ok) {
			return result.error;
		}
		revalidator.revalidate();
		return undefined;
	}

	async function move(groupProjects: ProjectSummary[], index: number, direction: -1 | 1) {
		const ids = groupProjects.map((project) => project.id);
		const target = index + direction;
		if (target < 0 || target >= ids.length) return;
		[ids[index], ids[target]] = [ids[target], ids[index]];
		setListError((await request("/api/admin/projects/reorder", "PUT", { ids })) ?? null);
	}

	async function toggleFeatured(project: ProjectSummary) {
		const error = await request(`/api/admin/projects/${project.id}/featured`, "PUT", {
			featured: !project.featured,
		});
		setListError(error ? `Failed to update "${project.name}": ${error}` : null);
	}

	return (
		<main>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h1 className="text-lg font-bold">Projects</h1>
				<div className="flex gap-2">
					<Link to="/admin/projects/new?kind=product" className={`${primaryButtonClass} px-3 py-1.5`}>
						New product
					</Link>
					<Link to="/admin/projects/new?kind=work" className={`${primaryButtonClass} px-3 py-1.5`}>
						New work
					</Link>
				</div>
			</div>

			<p className="mt-2 text-xs text-neutral-400">
				Star items to feature them on the home page; every published item has its own page and is
				listed on /products or /work.
			</p>

			{listError && (
				<p
					role="alert"
					className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400"
				>
					{listError}
				</p>
			)}

			{projects.length === 0 ? (
				<p className="mt-8 text-sm text-neutral-400">No projects yet.</p>
			) : (
				<div className="mt-8 space-y-10">
					{PROJECT_GROUPS.map(({ kind, label }) => {
						const groupProjects = projects.filter((project) => project.kind === kind);
						if (groupProjects.length === 0) return null;
						return (
							<section key={kind}>
								<h2 className="text-sm text-neutral-400 dark:text-neutral-500">{label}</h2>
								<ul className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
									{groupProjects.map((project, index) => (
										<li key={project.id} className="flex items-center justify-between gap-4 py-3">
											<FeaturedStarButton
												featured={project.featured}
												itemName={project.name}
												onToggle={() => toggleFeatured(project)}
											/>
											<Link to={`/admin/projects/${project.id}/edit`} className="group min-w-0 flex-1">
												<p className="truncate text-sm">
													<span className="font-medium text-neutral-900 group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
														{project.name}
													</span>
													{project.tagline && (
														<span className="ml-2 italic text-neutral-400">{project.tagline}</span>
													)}
												</p>
												<p className="mt-0.5 truncate font-mono text-xs text-neutral-400 dark:text-neutral-500">
													{rowDetails(project)}
												</p>
											</Link>
											<div className="flex shrink-0 items-center gap-2 text-sm">
												<button
													type="button"
													onClick={() => move(groupProjects, index, -1)}
													disabled={index === 0}
													aria-label={`Move ${project.name} up`}
													className={rowButtonClass}
												>
													↑
												</button>
												<button
													type="button"
													onClick={() => move(groupProjects, index, 1)}
													disabled={index === groupProjects.length - 1}
													aria-label={`Move ${project.name} down`}
													className={rowButtonClass}
												>
													↓
												</button>
												<Link
													to={`/admin/projects/${project.id}/edit`}
													className="text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
												>
													Edit
												</Link>
											</div>
										</li>
									))}
								</ul>
							</section>
						);
					})}
				</div>
			)}
		</main>
	);
}
