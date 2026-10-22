import type { JSONContent } from "@tiptap/core";

/**
 * How post bodies are stored in `posts.content_json`: `{ version, doc }`.
 * The version can't live on `doc` itself (ProseMirror rejects attributes a
 * node type doesn't declare). Bump it, and handle the old shape in
 * parseStoredContent, whenever the schema changes incompatibly.
 *
 * Deliberately free of runtime Tiptap imports: ~/lib/schemas uses this and
 * is bundled into every admin form.
 */
export const CONTENT_FORMAT_VERSION = 1;

/** Upper bound on a stored document (JSON characters). */
export const MAX_CONTENT_JSON_LENGTH = 1_000_000;

export type StoredContent = { version: number; doc: JSONContent };

export function storedContent(doc: JSONContent): StoredContent {
	return { version: CONTENT_FORMAT_VERSION, doc };
}

/** Structural check for a current-version stored document. */
export function isStoredContent(value: unknown): value is StoredContent {
	if (typeof value !== "object" || value === null) return false;
	const candidate = value as Partial<StoredContent>;
	return (
		candidate.version === CONTENT_FORMAT_VERSION &&
		typeof candidate.doc === "object" &&
		candidate.doc !== null &&
		candidate.doc.type === "doc" &&
		(candidate.doc.content === undefined || Array.isArray(candidate.doc.content))
	);
}

/** Parses a `content_json` column value; null for missing or unrecognised data. */
export function parseStoredContent(value: string | null | undefined): StoredContent | null {
	if (!value) return null;
	try {
		const parsed: unknown = JSON.parse(value);
		if (isStoredContent(parsed)) return parsed;
	} catch {
		// fall through
	}
	return null;
}

/**
 * The document's readable text (block boundaries become spaces; math and
 * diagrams are skipped), for summaries and descriptions.
 */
export function documentPlainText(doc: JSONContent): string {
	const parts: string[] = [];
	const visit = (node: JSONContent) => {
		if (node.type === "codeBlock" || node.type === "blockMath" || node.type === "inlineMath") return;
		if (node.type === "image") return;
		if (node.text) parts.push(node.text);
		node.content?.forEach(visit);
		if (node.type !== "text") parts.push(" ");
	};
	visit(doc);
	return parts.join("").replace(/\s+/g, " ").trim();
}
