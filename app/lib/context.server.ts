import { createContext } from "react-router";

/**
 * Bridges Cloudflare bindings into React Router loaders/actions/middleware.
 * Set per-request in workers/app.ts, read with `context.get(cloudflareContext)`.
 */
export const cloudflareContext = createContext<{
	env: Env;
	ctx: ExecutionContext;
}>();
