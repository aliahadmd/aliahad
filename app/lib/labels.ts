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

export type ProjectGroup = {
	kind: ProjectKind;
	/** Group name: page title, About subheading, admin section */
	label: string;
	/** Public archive page listing every published item of this kind */
	path: string;
	/** Home-page section heading when items are featured */
	featuredHeading: string;
	/** Text of the home-page link to `path` */
	allLabel: string;
	/** Meta description for the archive page */
	description: string;
};

/** Project groups in display order. */
export const PROJECT_GROUPS: ProjectGroup[] = [
	{
		kind: "product",
		label: "Products",
		path: "/products",
		featuredHeading: "Featured products",
		allLabel: "All products",
		description: "Things you can use, free or paid.",
	},
	{
		kind: "work",
		label: "Selected work",
		path: "/work",
		featuredHeading: "Selected work",
		allLabel: "All work",
		description: "Projects I have built.",
	},
];

/** About page sections in admin display order. */
export const ABOUT_SECTION_LABELS: { key: AboutSection; label: string }[] = [
	{ key: "work", label: "Work" },
	{ key: "education", label: "Education" },
	{ key: "skills", label: "Skills" },
	{ key: "awards", label: "Awards & Certifications" },
	{ key: "languages", label: "Languages" },
];
