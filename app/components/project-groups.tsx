import { Link } from "react-router";
import type { ProjectSummary } from "../../database/schema";
import { PROJECT_GROUPS } from "~/lib/labels";
import { formatPriceShort, hasPricing, productDetails, workDetails } from "~/lib/project-details";
import { projectPath } from "~/lib/project-groups";

/** Right-hand fact on a row: the price for products, the period for work. */
function rowFact(project: ProjectSummary): string | null {
	if (project.kind === "product") {
		return hasPricing(project.details) ? formatPriceShort(productDetails(project.details)) : null;
	}
	return workDetails(project.details).period;
}

function ProjectRow({ project }: { project: ProjectSummary }) {
	const fact = rowFact(project);
	return (
		<Link to={projectPath(project)} className="group flex items-baseline justify-between gap-4">
			<span className="min-w-0 text-[15px]">
				<span className="font-medium text-neutral-900 transition-colors group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
					{project.name}
				</span>
				{project.tagline && (
					<span className="ml-2 italic text-neutral-400">{project.tagline}</span>
				)}
			</span>
			{fact && (
				<span className="shrink-0 font-mono text-xs text-neutral-400 transition-colors group-hover:text-neutral-700 dark:text-neutral-500 dark:group-hover:text-neutral-300">
					{fact}
				</span>
			)}
		</Link>
	);
}

/** One project per row, in the order given (manual admin order). */
export function ProjectList({ projects, className }: { projects: ProjectSummary[]; className?: string }) {
	return (
		<ul className={`space-y-3.5 ${className ?? ""}`}>
			{projects.map((project) => (
				<li key={project.id}>
					<ProjectRow project={project} />
				</li>
			))}
		</ul>
	);
}

/** Every published project, grouped by kind under small subheadings (About page). */
export function ProjectGroups({ projects }: { projects: ProjectSummary[] }) {
	return (
		<div className="mt-5 space-y-9">
			{PROJECT_GROUPS.map(({ kind, label }) => {
				const groupProjects = projects.filter((project) => project.kind === kind);
				if (groupProjects.length === 0) return null;
				return (
					<div key={kind}>
						<h3 className="font-mono text-xs text-neutral-400 dark:text-neutral-500">
							{label}
						</h3>
						<ProjectList projects={groupProjects} className="mt-4" />
					</div>
				);
			})}
		</div>
	);
}
