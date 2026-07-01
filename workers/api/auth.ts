import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { loginSchema } from "../../app/lib/schemas";
import {
	checkPassword,
	clearSessionCookie,
	createSessionToken,
	sessionCookie,
} from "../../app/lib/session.server";

export const authRoutes = new Hono<{ Bindings: Env }>();

authRoutes.post("/login", zValidator("json", loginSchema), async (c) => {
	const { password } = c.req.valid("json");
	if (!(await checkPassword(password, c.env.ADMIN_PASSWORD))) {
		return c.json({ error: "Incorrect password" }, 401);
	}
	const token = await createSessionToken(c.env.SESSION_SECRET);
	c.header("Set-Cookie", sessionCookie(token, c.req.url));
	return c.json({ ok: true });
});

authRoutes.post("/logout", (c) => {
	c.header("Set-Cookie", clearSessionCookie(c.req.url));
	return c.json({ ok: true });
});
