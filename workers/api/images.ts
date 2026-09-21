import { Hono } from "hono";
import type { Context } from "hono";

const ALLOWED_TYPES: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/gif": "gif",
	"image/avif": "avif",
};

const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export const imageRoutes = new Hono<{ Bindings: Env }>();

imageRoutes.get("/", async (c) => {
	const cursor = c.req.query("cursor");
	const list = await c.env.STORAGE.list({ limit: 500, cursor: cursor || undefined });
	return c.json({
		images: list.objects.map((object) => ({
			key: object.key,
			size: object.size,
			uploaded: object.uploaded,
			url: `/images/${object.key}`,
		})),
		// Pass back as ?cursor= to fetch the next page
		nextCursor: list.truncated ? list.cursor : null,
	});
});

imageRoutes.post("/", async (c) => {
	const form = await c.req.formData();
	const file = form.get("image");
	if (!(file instanceof File)) {
		return c.json({ error: "Missing image file" }, 400);
	}
	const ext = ALLOWED_TYPES[file.type];
	if (!ext) {
		return c.json({ error: "Unsupported image type" }, 415);
	}
	if (file.size > MAX_SIZE_BYTES) {
		return c.json({ error: "Image exceeds the 5 MB limit" }, 413);
	}

	const bytes = await file.arrayBuffer();
	// Content-hash key: dedupes identical uploads and is safe to cache forever
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	const hash = [...new Uint8Array(digest)]
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("")
		.slice(0, 16);
	const key = `${hash}.${ext}`;

	await c.env.STORAGE.put(key, bytes, { httpMetadata: { contentType: file.type } });
	return c.json({ key, url: `/images/${key}` }, 201);
});

/** Mounted on the root app as GET /images/:key (public, immutable cache). */
export async function serveImage(c: Context<{ Bindings: Env }>) {
	const key = c.req.param("key");
	if (!key) {
		return c.json({ error: "Not found" }, 404);
	}
	const object = await c.env.STORAGE.get(key);
	if (!object) {
		return c.json({ error: "Not found" }, 404);
	}
	const headers = new Headers();
	object.writeHttpMetadata(headers);
	headers.set("Cache-Control", "public, max-age=31536000, immutable");
	headers.set("ETag", object.httpEtag);
	return new Response(object.body, { headers });
}
