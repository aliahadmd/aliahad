import { Link } from "react-router";
import type { ProjectSummary } from "../../database/schema";
import { projectDetails } from "~/lib/project-details";
import { projectPath } from "~/lib/project-groups";

function ProjectRow({ project }: { project: ProjectSummary }) {
	const fact = projectDetails(project.details).period;
	return (
		<Link to={projectPath(project)} className="group flex items-baseline justify-between gap-4">
			<span className="min-w-0 text-base">
				<span className="font-medium text-neutral-900 transition-colors group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
					{project.name}
				</span>
				{project.tagline && (
					<span className="ml-2 italic text-secondary">{project.tagline}</span>
				)}
			</span>
			{fact && (
				<span className="shrink-0 font-mono text-[11px] text-meta transition-colors group-hover:text-neutral-700 dark:group-hover:text-neutral-300">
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
