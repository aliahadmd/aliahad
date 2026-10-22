import type { Project } from "../../database/schema";
import { PROJECT_ACTION_LABELS, PROJECT_GROUPS } from "~/lib/labels";
import { ArrowUpRightIcon } from "./social-icons";

function ProjectRow({ project }: { project: Project }) {
	const content = (
		<>
			<span className="min-w-0 text-[15px]">
				<span className="font-medium text-neutral-900 transition-colors group-hover:text-neutral-500 dark:text-neutral-100 dark:group-hover:text-neutral-400">
					{project.name}
				</span>
				{project.tagline && (
					<span className="ml-2 italic text-neutral-400">{project.tagline}</span>
				)}
			</span>
			{project.url && (
				<span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-neutral-400 transition-colors group-hover:text-neutral-700 dark:text-neutral-500 dark:group-hover:text-neutral-300">
					{project.action ? PROJECT_ACTION_LABELS[project.action] : "View"}
					<ArrowUpRightIcon className="h-3 w-3" />
				</span>
			)}
		</>
	);

	if (project.url) {
		return (
			<a
				href={project.url}
				target="_blank"
				rel="noreferrer"
				className="group flex items-baseline justify-between gap-4"
			>
				{content}
			</a>
		);
	}

	return <div className="flex items-baseline justify-between gap-4">{content}</div>;
}

/** One project per row, in the order given (manual admin order). */
export function ProjectList({ projects, className }: { projects: Project[]; className?: string }) {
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
export function ProjectGroups({ projects }: { projects: Project[] }) {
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
