import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
	resolve: {
		tsconfigPaths: true,
	},
	// Pre-bundle client-only deps so Vite doesn't re-optimize mid-session
	// (a late optimization pass can briefly load two React copies in dev).
	optimizeDeps: {
		include: [
			"react",
			"react-dom",
			"react-hook-form",
			"@hookform/resolvers/zod",
			"zod",
			"@mdxeditor/editor",
			"react-markdown",
			"remark-gfm",
			"rehype-raw",
			"remark-math",
			"rehype-katex",
			"mermaid",
		],
	},
	plugins: [
		cloudflare({ viteEnvironment: { name: "ssr" } }),
		tailwindcss(),
		reactRouter(),
	],
});
