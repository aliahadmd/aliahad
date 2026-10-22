import type { ProjectKind } from "../../database/schema";
import { projectGroup } from "~/lib/project-groups";
import { usePublicLayoutData } from "~/lib/public-layout";
import { ProjectList } from "./project-groups";

/**
 * The full archive for one project kind, in the admin's manual order. The
 * public layout already loaded every published project, so this page needs
 * no loader of its own.
 */
export function ProjectGroupPage({ kind }: { kind: ProjectKind }) {
	const group = projectGroup(kind);
	const { projects } = usePublicLayoutData();
	const items = projects.filter((project) => project.kind === kind);
	return (
		<main>
			<h1 className="editorial-heading text-3xl">{group.label}</h1>
			<p className="mt-3 text-[15px] italic text-neutral-500 dark:text-neutral-400">
				{group.description}
			</p>
			{items.length === 0 ? (
				<p className="mt-10 text-neutral-400">Nothing here yet.</p>
			) : (
				<ProjectList projects={items} className="mt-10" />
			)}
		</main>
	);
}
