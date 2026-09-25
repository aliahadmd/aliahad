const COMBINING_MARKS = /[\u0300-\u036f]/g;
/** Everything slugPattern (~/lib/schemas) rejects, except separators. */
const SLUG_UNSAFE = /[^\p{Ll}\p{Lo}\p{Lm}\p{M}\p{Nd}\s_-]/gu;

/**
 * Title → slug. Latin diacritics are folded ("Café" → "cafe"); other scripts
 * are kept as-is ("আমার লেখা" → "আমার-লেখা") and percent-encoded in URLs.
 */
export function slugify(input: string): string {
	return input
		.toLowerCase()
		.normalize("NFKD")
		.replace(COMBINING_MARKS, "")
		.replace(SLUG_UNSAFE, "")
		.trim()
		.replace(/[\s_-]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.normalize("NFC");
}
