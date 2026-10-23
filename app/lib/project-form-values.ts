import type { Project, ProjectKind } from "../../database/schema";
import { parseStoredContent } from "./editor/format";
import { productDetails, workDetails } from "./project-details";
import type { ProjectFormValues } from "./schemas";

/** Blank form for a new project of one type. */
export function newProjectValues(kind: ProjectKind): ProjectFormValues {
	return {
		name: "",
		slug: "",
		tagline: "",
		url: "",
		kind,
		action: "",
		status: "draft",
		featured: false,
		coverKey: null,
		content: "",
		contentJson: null,
		tags: [],
		links: [],
		highlights: [],
		product: productDetails(null),
		work: workDetails(null),
	};
}

/** A stored project as form values (both types' details, defaults filled in). */
export function projectFormValues(project: Project): ProjectFormValues {
	return {
		name: project.name,
		slug: project.slug,
		tagline: project.tagline,
		url: project.url ?? "",
		kind: project.kind,
		action: project.action ?? "",
		status: project.status,
		featured: project.featured,
		coverKey: project.coverKey,
		content: project.content,
		contentJson: parseStoredContent(project.contentJson),
		tags: project.tags,
		links: project.links,
		highlights: project.highlights,
		product: productDetails(project.details),
		work: workDetails(project.details),
	};
}
