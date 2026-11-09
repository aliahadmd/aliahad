import type { Route } from "./+types/projects";
import { ProjectList } from "~/components/project-groups";
import { findPublicLayoutData, usePublicLayoutData } from "~/lib/public-layout";
import { canonicalTags } from "~/lib/seo";

const DESCRIPTION = "Open-source work and projects I have built.";

export function meta({ matches }: Route.MetaArgs) {
	const layout = findPublicLayoutData(matches);
	const name = layout?.settings.displayName;
	const title = name ? `Projects — ${name}` : "Projects";
	return [
		{ title },
		{ name: "description", content: DESCRIPTION },
		{ property: "og:title", content: title },
		{ property: "og:description", content: DESCRIPTION },
		{ property: "og:type", content: "website" },
		...(layout ? canonicalTags(layout.origin, "/projects") : []),
	];
}

export default function ProjectsPage() {
	const { projects } = usePublicLayoutData();

	return (
		<main>
			<h1 className="editorial-heading text-3xl">Projects</h1>
			<p className="mt-3 text-base italic text-secondary">{DESCRIPTION}</p>

			{projects.length === 0 ? (
				<p className="mt-10 text-meta">Nothing here yet.</p>
			) : (
				<ProjectList projects={projects} className="mt-10" />
			)}
		</main>
	);
}
