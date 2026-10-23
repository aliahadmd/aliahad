import { Hono } from "hono";
import type { Context } from "hono";
import { listImageReferences } from "../../app/lib/data/media.server";
import { getDb } from "../../app/lib/db.server";
import {
	bytesMatchType,
	MAX_MEDIA_BYTES,
	MEDIA_KEY_PATTERN,
	MEDIA_TYPES,
	sniffContainer,
} from "../../app/lib/media";

// Multipart framing overhead allowed on top of the file itself
const FORM_OVERHEAD_BYTES = 64 * 1024;
const STORAGE_LIST_PAGE_SIZE = 500;

/** Image MIME type for each sniffed image container. */
const IMAGE_TYPE_BY_CONTAINER: Record<string, string> = {
	jpeg: "image/jpeg",
	png: "image/png",
	gif: "image/gif",
	webp: "image/webp",
	avif: "image/avif",
};

export const imageRoutes = new Hono<{ Bindings: Env }>();

imageRoutes.get("/", async (c) => {
	const cursor = c.req.query("cursor");
	const [list, references] = await Promise.all([
		c.env.STORAGE.list({
			limit: STORAGE_LIST_PAGE_SIZE,
			cursor: cursor || undefined,
			include: ["httpMetadata"],
		}),
		listImageReferences(getDb(c.env)),
	]);
	return c.json({
		images: list.objects.map((object) => ({
			key: object.key,
			size: object.size,
			uploaded: object.uploaded,
			contentType: object.httpMetadata?.contentType ?? null,
			url: mediaUrl(object.key, object.httpMetadata?.contentType),
			referenced: references.isReferenced(object.key),
		})),
		// Pass back as ?cursor= to fetch the next page
		nextCursor: list.truncated ? list.cursor : null,
	});
});

/** Single-request upload for images (small enough to buffer). */
imageRoutes.post("/", async (c) => {
	const maxBytes = MAX_MEDIA_BYTES.image;
	// Reject oversized bodies before buffering them into memory
	const declaredLength = Number(c.req.header("Content-Length"));
	if (Number.isFinite(declaredLength) && declaredLength > maxBytes + FORM_OVERHEAD_BYTES) {
		return c.json({ error: "Image exceeds the 10 MB limit" }, 413);
	}
	const form = await c.req.formData();
	const file = form.get("image");
	if (!(file instanceof File)) {
		return c.json({ error: "Missing image file" }, 400);
	}
	if (file.size > maxBytes) {
		return c.json({ error: "Image exceeds the 10 MB limit" }, 413);
	}

	const bytes = await file.arrayBuffer();
	// The bytes decide the type, not the browser's claim
	const container = sniffContainer(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 16)));
	const type = container ? IMAGE_TYPE_BY_CONTAINER[container] : undefined;
	const rule = type ? MEDIA_TYPES[type] : undefined;
	if (!type || !rule) {
		return c.json({ error: "Unsupported image type" }, 415);
	}

	// Content-hash key: dedupes identical uploads and is safe to cache forever
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	const hash = [...new Uint8Array(digest)]
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("")
		.slice(0, 16);
	const key = `${hash}.${rule.ext}`;

	await c.env.STORAGE.put(key, bytes, { httpMetadata: { contentType: type } });
	return c.json({ key, url: `/images/${key}` }, 201);
});

// Deletes only objects nothing references, so a live page can never lose one
imageRoutes.delete("/:key", async (c) => {
	const key = c.req.param("key");
	if (!MEDIA_KEY_PATTERN.test(key)) {
		return c.json({ error: "Invalid media key" }, 400);
	}
	const references = await listImageReferences(getDb(c.env));
	if (references.isReferenced(key)) {
		return c.json({ error: "Still in use" }, 409);
	}
	await c.env.STORAGE.delete(key);
	return c.json({ ok: true });
});

/** Public URL for a stored object: images under /images, audio/video under /media. */
export function mediaUrl(key: string, contentType?: string | null): string {
	return contentType?.startsWith("image/") || /\.(?:jpg|png|webp|gif|avif)$/.test(key)
		? `/images/${key}`
		: `/media/${key}`;
}

// ---------- Multipart uploads (audio/video) ----------

export const mediaUploadRoutes = new Hono<{ Bindings: Env }>();

/** Start an upload: validates type + size and picks the (server-side) key. */
mediaUploadRoutes.post("/", async (c) => {
	const body = (await c.req.json().catch(() => null)) as { type?: unknown; size?: unknown } | null;
	const type = typeof body?.type === "string" ? body.type : "";
	const size = typeof body?.size === "number" ? body.size : Number.NaN;
	const rule = MEDIA_TYPES[type];
	if (!rule || rule.kind === "image") {
		return c.json({ error: "Unsupported audio/video type" }, 415);
	}
	if (!Number.isFinite(size) || size <= 0 || size > MAX_MEDIA_BYTES[rule.kind]) {
		const limitMb = MAX_MEDIA_BYTES[rule.kind] / (1024 * 1024);
		return c.json({ error: `${rule.kind === "video" ? "Video" : "Audio"} exceeds the ${limitMb} MB limit` }, 413);
	}
	const key = `${crypto.randomUUID()}.${rule.ext}`;
	const upload = await c.env.STORAGE.createMultipartUpload(key, {
		httpMetadata: { contentType: type },
	});
	return c.json({ key, uploadId: upload.uploadId }, 201);
});

/** Upload one part (raw body). Parts are sized by the client (MEDIA_PART_BYTES). */
mediaUploadRoutes.put("/:uploadId/parts/:partNumber", async (c) => {
	const key = c.req.query("key") ?? "";
	const partNumber = Number(c.req.param("partNumber"));
	if (!MEDIA_KEY_PATTERN.test(key) || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10_000) {
		return c.json({ error: "Invalid upload part" }, 400);
	}
	const bytes = await c.req.arrayBuffer();
	if (bytes.byteLength === 0) {
		return c.json({ error: "Empty part" }, 400);
	}
	const upload = c.env.STORAGE.resumeMultipartUpload(key, c.req.param("uploadId"));
	const part = await upload.uploadPart(partNumber, bytes);
	return c.json(part);
});

/**
 * Finish an upload, then verify what actually landed: total size within the
 * limit and leading bytes matching the declared type. Anything else is
 * deleted.
 */
mediaUploadRoutes.post("/:uploadId/complete", async (c) => {
	const body = (await c.req.json().catch(() => null)) as {
		key?: unknown;
		parts?: { partNumber: number; etag: string }[];
	} | null;
	const key = typeof body?.key === "string" ? body.key : "";
	const parts = Array.isArray(body?.parts) ? body.parts : [];
	if (!MEDIA_KEY_PATTERN.test(key) || parts.length === 0) {
		return c.json({ error: "Invalid upload" }, 400);
	}
	const upload = c.env.STORAGE.resumeMultipartUpload(key, c.req.param("uploadId"));
	const object = await upload.complete(parts);

	const type = object.httpMetadata?.contentType ?? "";
	const rule = MEDIA_TYPES[type];
	const head = await c.env.STORAGE.get(key, { range: { offset: 0, length: 32 } });
	const leading = head ? new Uint8Array(await head.arrayBuffer()) : new Uint8Array();
	if (!rule || object.size > MAX_MEDIA_BYTES[rule.kind] || !bytesMatchType(leading, type)) {
		await c.env.STORAGE.delete(key);
		return c.json({ error: "The file's contents don't match its type" }, 415);
	}
	return c.json({ key, url: `/media/${key}`, size: object.size }, 201);
});

/** Abandon an upload (client error or cancel) so its parts don't linger. */
mediaUploadRoutes.delete("/:uploadId", async (c) => {
	const key = c.req.query("key") ?? "";
	if (!MEDIA_KEY_PATTERN.test(key)) {
		return c.json({ error: "Invalid upload" }, 400);
	}
	await c.env.STORAGE.resumeMultipartUpload(key, c.req.param("uploadId")).abort();
	return c.json({ ok: true });
});

// ---------- Serving ----------

/**
 * GET /images/:key and /media/:key (public, immutable cache). Honors Range
 * (video seeking; Safari won't play video without it) and conditional
 * requests.
 */
export async function serveMedia(c: Context<{ Bindings: Env }>) {
	const key = c.req.param("key");
	if (!key) {
		return c.json({ error: "Not found" }, 404);
	}
	const requestHeaders = c.req.raw.headers;
	const object = await c.env.STORAGE.get(key, {
		onlyIf: requestHeaders,
		range: requestHeaders.has("Range") ? requestHeaders : undefined,
	});
	if (!object) {
		return c.json({ error: "Not found" }, 404);
	}

	const headers = new Headers();
	object.writeHttpMetadata(headers);
	headers.set("Cache-Control", "public, max-age=31536000, immutable");
	headers.set("ETag", object.httpEtag);
	headers.set("Accept-Ranges", "bytes");

	if (!("body" in object)) {
		return new Response(null, { status: 304, headers });
	}

	const range = object.range as { offset?: number; length?: number; suffix?: number } | undefined;
	if (requestHeaders.has("Range") && range) {
		const offset = range.suffix !== undefined ? object.size - range.suffix : (range.offset ?? 0);
		const length = range.suffix ?? range.length ?? object.size - offset;
		headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
		headers.set("Content-Length", String(length));
		return new Response(object.body, { status: 206, headers });
	}
	headers.set("Content-Length", String(object.size));
	return new Response(object.body, { headers });
}
