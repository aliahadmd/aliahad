import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

type LimiterName = "AUTH_RATE_LIMITER" | "LIKE_RATE_LIMITER" | "CONTACT_RATE_LIMITER";

export function clientIp(c: Context<{ Bindings: Env }>): string {
	return c.req.header("CF-Connecting-IP") ?? "unknown";
}

/**
 * Per-IP limit backed by a Workers rate-limit binding (limits are set in
 * wrangler.jsonc). A missing binding fails open so local tooling without it
 * keeps working; production always has it.
 */
export function rateLimit(name: LimiterName) {
	return createMiddleware<{ Bindings: Env }>(async (c, next) => {
		const limiter = c.env[name];
		if (limiter) {
			const { success } = await limiter.limit({ key: clientIp(c) });
			if (!success) {
				return c.json({ error: "Too many requests, try again in a minute" }, 429);
			}
		}
		await next();
	});
}
