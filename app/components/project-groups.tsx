import type { Project, ProjectAction, ProjectKind } from "../../database/schema";
import { ArrowUpRightIcon } from "./social-icons";

const ACTION_LABELS: Record<ProjectAction, string> = {
	view: "View",
	demo: "Demo",
	"case-study": "Case study",
	buy: "Buy",
	subscribe: "Subscribe",
	download: "Download",
};

const GROUPS: { kind: ProjectKind; label: string }[] = [
	{ kind: "product", label: "Products" },
	{ kind: "work", label: "Selected work" },
];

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
					{project.action ? ACTION_LABELS[project.action] : "View"}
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

export function ProjectGroups({ projects }: { projects: Project[] }) {
	return (
		<div className="mt-5 space-y-9">
			{GROUPS.map(({ kind, label }) => {
				const groupProjects = projects.filter((project) => project.kind === kind);
				if (groupProjects.length === 0) return null;
				return (
					<div key={kind}>
						<h3 className="font-mono text-xs text-neutral-400 dark:text-neutral-500">
							{label}
						</h3>
						<ul className="mt-4 space-y-3.5">
							{groupProjects.map((project) => (
								<li key={project.id}>
									<ProjectRow project={project} />
								</li>
							))}
						</ul>
					</div>
				);
			})}
		</div>
	);
}
