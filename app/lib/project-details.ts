/**
 * Project metadata (stored as JSON in projects.details) plus the shared list
 * fields (tags, links, highlights). Client-safe: used by the schema, Zod
 * validation, the admin form and the public pages.
 */

export type ProjectDetails = {
	role?: string | null;
	/** Free text, e.g. "2024 – 2025" */
	period?: string | null;
	client?: string | null;
};

/** A result shown in the highlights strip, e.g. { value: "10k+", label: "monthly users" }. */
export type Highlight = { value: string; label: string };

/** An extra link, e.g. { label: "Source", url: "https://github.com/…" }. */
export type ProjectLink = { label: string; url: string };

export const MAX_HIGHLIGHTS = 4;
export const MAX_HIGHLIGHT_VALUE = 16;
export const MAX_HIGHLIGHT_LABEL = 48;
export const MAX_LINKS = 6;
export const MAX_TAGS = 12;

export function defaultProjectDetails(): Required<ProjectDetails> {
	return { role: null, period: null, client: null };
}

/** Stored JSON → normalized project details (missing fields fall back to null). */
export function projectDetails(details: ProjectDetails | null | undefined): Required<ProjectDetails> {
	return {
		role: details?.role ?? null,
		period: details?.period ?? null,
		client: details?.client ?? null,
	};
}
