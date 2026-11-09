/** Public detail page of a project: /projects/<slug>. */
export function projectPath(project: { slug: string }): string {
	return `/projects/${encodeURIComponent(project.slug)}`;
}
