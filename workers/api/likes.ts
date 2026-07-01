import { Hono } from "hono";
import { likePost } from "../../app/lib/data/posts.server";
import { getDb } from "../../app/lib/db.server";

export const likeRoutes = new Hono<{ Bindings: Env }>();

likeRoutes.post("/:slug/like", async (c) => {
	const result = await likePost(getDb(c.env), c.req.param("slug"));
	if (!result) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json({ likes: result.likes });
});
