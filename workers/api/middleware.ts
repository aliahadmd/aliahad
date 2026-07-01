import { createMiddleware } from "hono/factory";
import { isAuthenticated } from "../../app/lib/session.server";

export const requireAdmin = createMiddleware<{ Bindings: Env }>(async (c, next) => {
	if (!(await isAuthenticated(c.req.raw, c.env))) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	await next();
});
