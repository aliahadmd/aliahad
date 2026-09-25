import type { MetaDescriptor } from "react-router";

/**
 * <link rel="canonical"> + og:url for a public page. Loaders pass their
 * request origin; non-canonical hosts never get this far because
 * workers/app.ts redirects them first.
 */
export function canonicalTags(origin: string, path: string): MetaDescriptor[] {
	const href = new URL(path, origin).href;
	return [
		{ tagName: "link", rel: "canonical", href },
		{ property: "og:url", content: href },
	];
}
