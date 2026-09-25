import { Hono } from "hono";
import { likePost } from "../../app/lib/data/posts.server";
import { getDb } from "../../app/lib/db.server";
import { signHmac } from "../../app/lib/session.server";
import { clientIp, rateLimit } from "./rate-limit";

export const likeRoutes = new Hono<{ Bindings: Env }>();

likeRoutes.post("/:slug/like", rateLimit("LIKE_RATE_LIMITER"), async (c) => {
	const slug = c.req.param("slug");
	// Keyed HMAC so the stored value cannot be reversed to an IP address
	const visitorHash = await signHmac(c.env.SESSION_SECRET, `like:${clientIp(c)}`);
	const result = await likePost(getDb(c.env), slug, visitorHash);
	if (!result) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json({ likes: result.likes });
});
