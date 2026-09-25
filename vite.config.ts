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
			// Markdown rendering (react-markdown, remark/rehype, KaTeX) is
			// server-only; mermaid is the one diagram lib the client loads.
			"mermaid",
		],
	},
	build: {
		// Never inline fonts as data: URIs — the CSP's font-src 'self' blocks
		// them (KaTeX's smaller glyph fonts would otherwise silently fail).
		assetsInlineLimit: (filePath) => (/\.(woff2?|ttf|otf|eot)$/.test(filePath) ? false : undefined),
	},
	plugins: [
		cloudflare({ viteEnvironment: { name: "ssr" } }),
		tailwindcss(),
		reactRouter(),
	],
});
