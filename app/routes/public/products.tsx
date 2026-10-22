import type { Route } from "./+types/products";
import { ProjectGroupPage } from "~/components/project-group-page";
import { projectGroupMeta } from "~/lib/project-groups";
import { findPublicLayoutData } from "~/lib/public-layout";

export function meta({ matches }: Route.MetaArgs) {
	return projectGroupMeta("product", findPublicLayoutData(matches));
}

export default function Products() {
	return <ProjectGroupPage kind="product" />;
}
