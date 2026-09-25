import { Hono } from "hono";
import type { Context } from "hono";
import { listImageReferences } from "../../app/lib/data/media.server";
import { getDb } from "../../app/lib/db.server";

const ALLOWED_TYPES: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/gif": "gif",
	"image/avif": "avif",
};

const MAX_SIZE_BYTES = 5 * 1024 * 1024;
// Multipart framing overhead allowed on top of the file itself
const MAX_BODY_BYTES = MAX_SIZE_BYTES + 64 * 1024;
const STORAGE_LIST_PAGE_SIZE = 500;

/** Content-hash keys produced by the upload handler, e.g. `0123abcd….png`. */
const IMAGE_KEY_PATTERN = /^[0-9a-f]{16}\.(?:jpg|png|webp|gif|avif)$/;

/**
 * Detects the real image type from its leading bytes. The browser-supplied
 * MIME type is only a claim; the stored Content-Type must match the bytes.
 */
function sniffImageType(bytes: Uint8Array): string | null {
	const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
	if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
	if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "image/gif";
	if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
	if (ascii(4, 8) === "ftyp" && /^avi[fs]$/.test(ascii(8, 12))) return "image/avif";
	return null;
}

export const imageRoutes = new Hono<{ Bindings: Env }>();

imageRoutes.get("/", async (c) => {
	const cursor = c.req.query("cursor");
	const [list, references] = await Promise.all([
		c.env.STORAGE.list({ limit: STORAGE_LIST_PAGE_SIZE, cursor: cursor || undefined }),
		listImageReferences(getDb(c.env)),
	]);
	return c.json({
		images: list.objects.map((object) => ({
			key: object.key,
			size: object.size,
			uploaded: object.uploaded,
			url: `/images/${object.key}`,
			referenced: references.isReferenced(object.key),
		})),
		// Pass back as ?cursor= to fetch the next page
		nextCursor: list.truncated ? list.cursor : null,
	});
});

imageRoutes.post("/", async (c) => {
	// Reject oversized bodies before buffering them into memory
	const declaredLength = Number(c.req.header("Content-Length"));
	if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
		return c.json({ error: "Image exceeds the 5 MB limit" }, 413);
	}
	const form = await c.req.formData();
	const file = form.get("image");
	if (!(file instanceof File)) {
		return c.json({ error: "Missing image file" }, 400);
	}
	if (file.size > MAX_SIZE_BYTES) {
		return c.json({ error: "Image exceeds the 5 MB limit" }, 413);
	}

	const bytes = await file.arrayBuffer();
	const type = sniffImageType(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 16)));
	const ext = type ? ALLOWED_TYPES[type] : undefined;
	if (!type || !ext) {
		return c.json({ error: "Unsupported image type" }, 415);
	}

	// Content-hash key: dedupes identical uploads and is safe to cache forever
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	const hash = [...new Uint8Array(digest)]
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("")
		.slice(0, 16);
	const key = `${hash}.${ext}`;

	await c.env.STORAGE.put(key, bytes, { httpMetadata: { contentType: type } });
	return c.json({ key, url: `/images/${key}` }, 201);
});

// Deletes only images nothing references, so a live page can never lose one
imageRoutes.delete("/:key", async (c) => {
	const key = c.req.param("key");
	if (!IMAGE_KEY_PATTERN.test(key)) {
		return c.json({ error: "Invalid image key" }, 400);
	}
	const references = await listImageReferences(getDb(c.env));
	if (references.isReferenced(key)) {
		return c.json({ error: "Image is still in use" }, 409);
	}
	await c.env.STORAGE.delete(key);
	return c.json({ ok: true });
});

/** Mounted on the root app as GET /images/:key (public, immutable cache). */
export async function serveImage(c: Context<{ Bindings: Env }>) {
	const key = c.req.param("key");
	if (!key) {
		return c.json({ error: "Not found" }, 404);
	}
	// onlyIf evaluates If-None-Match / If-Modified-Since against the object
	const object = await c.env.STORAGE.get(key, { onlyIf: c.req.raw.headers });
	if (!object) {
		return c.json({ error: "Not found" }, 404);
	}
	const headers = new Headers();
	object.writeHttpMetadata(headers);
	headers.set("Cache-Control", "public, max-age=31536000, immutable");
	headers.set("ETag", object.httpEtag);
	if (!("body" in object)) {
		return new Response(null, { status: 304, headers });
	}
	return new Response(object.body, { headers });
}
