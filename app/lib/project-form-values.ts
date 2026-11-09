import type { Project } from "../../database/schema";
import { parseStoredContent } from "./editor/format";
import { projectDetails } from "./project-details";
import type { ProjectFormValues } from "./schemas";

/** Blank form for a new project. */
export function newProjectValues(): ProjectFormValues {
	return {
		name: "",
		slug: "",
		tagline: "",
		url: "",
		action: "",
		status: "draft",
		featured: false,
		coverKey: null,
		content: "",
		contentJson: null,
		tags: [],
		links: [],
		highlights: [],
		details: projectDetails(null),
	};
}

/** A stored project as form values (defaults filled in). */
export function projectFormValues(project: Project): ProjectFormValues {
	return {
		name: project.name,
		slug: project.slug,
		tagline: project.tagline,
		url: project.url ?? "",
		action: project.action ?? "",
		status: project.status,
		featured: project.featured,
		coverKey: project.coverKey,
		content: project.content,
		contentJson: parseStoredContent(project.contentJson),
		tags: project.tags,
		links: project.links,
		highlights: project.highlights,
		details: projectDetails(project.details),
	};
}
