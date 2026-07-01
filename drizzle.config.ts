import { defineConfig } from "drizzle-kit";

// Generate-only config: migrations are applied with `wrangler d1 migrations apply`,
// so no driver credentials are needed here.
export default defineConfig({
	dialect: "sqlite",
	schema: "./database/schema.ts",
	out: "./drizzle",
});
