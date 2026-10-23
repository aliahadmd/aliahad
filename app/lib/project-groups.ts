import type { MetaDescriptor } from "react-router";
import type { ProjectKind } from "../../database/schema";
import { PROJECT_GROUPS, type ProjectGroup } from "./labels";
import type { PublicLayoutData } from "./public-layout";
import { canonicalTags } from "./seo";

export function projectGroup(kind: ProjectKind): ProjectGroup {
	const group = PROJECT_GROUPS.find((candidate) => candidate.kind === kind);
	if (!group) throw new Error(`Unknown project kind: ${kind}`);
	return group;
}

/** Meta for /products and /work (layout data comes from findPublicLayoutData). */
export function projectGroupMeta(
	kind: ProjectKind,
	layout: PublicLayoutData | undefined,
): MetaDescriptor[] {
	const group = projectGroup(kind);
	const name = layout?.settings.displayName;
	const title = name ? `${group.label} — ${name}` : group.label;
	return [
		{ title },
		{ name: "description", content: group.description },
		{ property: "og:title", content: title },
		{ property: "og:description", content: group.description },
		{ property: "og:type", content: "website" },
		...(layout ? canonicalTags(layout.origin, group.path) : []),
	];
}

/** Public detail page of a project: /products/<slug> or /work/<slug>. */
export function projectPath(project: { kind: ProjectKind; slug: string }): string {
	return `${projectGroup(project.kind).path}/${encodeURIComponent(project.slug)}`;
}
