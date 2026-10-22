import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { createPost, deletePost, setPostFeatured, updatePost } from "../../app/lib/data/posts.server";
import { getDb } from "../../app/lib/db.server";
import { featuredToggleSchema, postInputSchema } from "../../app/lib/schemas";

function isUniqueConstraintError(err: unknown): boolean {
	const message =
		err instanceof Error
			? `${err.message} ${err.cause instanceof Error ? err.cause.message : ""}`
			: "";
	return message.includes("UNIQUE constraint failed");
}

export const adminPostRoutes = new Hono<{ Bindings: Env }>();

adminPostRoutes.post("/", zValidator("json", postInputSchema), async (c) => {
	try {
		const post = await createPost(getDb(c.env), c.req.valid("json"));
		return c.json({ id: post.id, slug: post.slug }, 201);
	} catch (err) {
		if (isUniqueConstraintError(err)) {
			return c.json({ error: "Slug already in use" }, 409);
		}
		throw err;
	}
});

adminPostRoutes.put("/:id", zValidator("json", postInputSchema), async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	try {
		const post = await updatePost(getDb(c.env), id, c.req.valid("json"));
		if (!post) {
			return c.json({ error: "Not found" }, 404);
		}
		return c.json({ id: post.id, slug: post.slug });
	} catch (err) {
		if (isUniqueConstraintError(err)) {
			return c.json({ error: "Slug already in use" }, 409);
		}
		throw err;
	}
});

adminPostRoutes.put("/:id/featured", zValidator("json", featuredToggleSchema), async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	if (!(await setPostFeatured(getDb(c.env), id, c.req.valid("json").featured))) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json({ ok: true });
});

adminPostRoutes.delete("/:id", async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	const deleted = await deletePost(getDb(c.env), id);
	if (!deleted) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json({ ok: true });
});
