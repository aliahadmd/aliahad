import type { Route } from "./+types/work";
import { ProjectGroupPage } from "~/components/project-group-page";
import { projectGroupMeta } from "~/lib/project-groups";
import { findPublicLayoutData } from "~/lib/public-layout";

export function meta({ matches }: Route.MetaArgs) {
	return projectGroupMeta("work", findPublicLayoutData(matches));
}

export default function Work() {
	return <ProjectGroupPage kind="work" />;
}
