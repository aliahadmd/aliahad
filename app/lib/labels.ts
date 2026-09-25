import type { AboutSection, ProjectAction, ProjectKind } from "../../database/schema";

/** Display labels shared by the public pages and the admin. */

export const PROJECT_ACTION_LABELS: Record<ProjectAction, string> = {
	view: "View",
	demo: "Demo",
	"case-study": "Case study",
	buy: "Buy",
	subscribe: "Subscribe",
	download: "Download",
};

/** Project groups in display order. */
export const PROJECT_GROUPS: { kind: ProjectKind; label: string }[] = [
	{ kind: "product", label: "Products" },
	{ kind: "work", label: "Selected work" },
];

/** About page sections in admin display order. */
export const ABOUT_SECTION_LABELS: { key: AboutSection; label: string }[] = [
	{ key: "work", label: "Work" },
	{ key: "education", label: "Education" },
	{ key: "skills", label: "Skills" },
	{ key: "awards", label: "Awards & Certifications" },
	{ key: "languages", label: "Languages" },
];
