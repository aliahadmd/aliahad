/**
 * SESSION_SECRET is a secret, so it never appears in wrangler.jsonc and
 * `wrangler types` only emits it when a local .dev.vars happens to exist.
 * Declaring it here keeps `pnpm typecheck` working on fresh clones; when
 * typegen also emits the member (identical type), the interface merge is a
 * no-op. Never hand-edit worker-configuration.d.ts — it is pure typegen
 * output and gets rewritten on every `pnpm cf-typegen`.
 */
interface Env {
	SESSION_SECRET: string;
}
