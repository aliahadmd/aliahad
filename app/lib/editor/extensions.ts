import type { AnyExtension, Extensions } from "@tiptap/core";
import { CodeBlock } from "@tiptap/extension-code-block";
import { Highlight } from "@tiptap/extension-highlight";
import { Image } from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Mathematics } from "@tiptap/extension-mathematics";
import { StarterKit } from "@tiptap/starter-kit";

/**
 * The post content schema, shared by the browser editor and the server
 * renderer (~/lib/editor/render.server). Anything added here must also be
 * handled by the renderer, or it will fall back to Tiptap's default HTML.
 * Storage format/versioning lives in ./format (kept Tiptap-free).
 */
/** Code block languages offered in the editor; keys must be Shiki language ids. */
export const CODE_LANGUAGES: Record<string, string> = {
	plaintext: "Plain text",
	typescript: "TypeScript",
	tsx: "TSX",
	javascript: "JavaScript",
	jsx: "JSX",
	json: "JSON",
	html: "HTML",
	css: "CSS",
	bash: "Bash",
	python: "Python",
	go: "Go",
	rust: "Rust",
	sql: "SQL",
	yaml: "YAML",
	markdown: "Markdown",
	diff: "Diff",
	java: "Java",
	c: "C",
	cpp: "C++",
	csharp: "C#",
	php: "PHP",
	swift: "Swift",
	kotlin: "Kotlin",
	dart: "Dart",
	// Not highlighted: rendered as a diagram on the public page
	mermaid: "Mermaid diagram",
};

export const MERMAID_LANGUAGE = "mermaid";

/** Fence names people actually type (or markdown imports carry) → CODE_LANGUAGES keys. */
const LANGUAGE_ALIASES: Record<string, string> = {
	js: "javascript",
	mjs: "javascript",
	cjs: "javascript",
	ts: "typescript",
	mts: "typescript",
	sh: "bash",
	shell: "bash",
	zsh: "bash",
	console: "bash",
	py: "python",
	yml: "yaml",
	md: "markdown",
	"c++": "cpp",
	cs: "csharp",
	"c#": "csharp",
	kt: "kotlin",
	rs: "rust",
	golang: "go",
	text: "plaintext",
	txt: "plaintext",
	plain: "plaintext",
};

/** Canonical language for a code block; unknown names fall back to plain text. */
export function normalizeCodeLanguage(language: unknown): string {
	const name = String(language ?? "").trim().toLowerCase();
	const canonical = LANGUAGE_ALIASES[name] ?? name;
	return canonical in CODE_LANGUAGES ? canonical : "plaintext";
}

type ContentExtensionOptions = {
	/** Browser-only: add a node view (language picker) without changing the schema. */
	extendCodeBlock?: (base: typeof CodeBlock) => AnyExtension;
};

const codeBlock = CodeBlock.configure({ defaultLanguage: "plaintext" });

export function contentExtensions(options: ContentExtensionOptions = {}): Extensions {
	return [
		StarterKit.configure({
			heading: { levels: [1, 2, 3] },
			link: {
				openOnClick: false,
				autolink: true,
				defaultProtocol: "https",
				// Only web and mail links survive parsing/pasting
				isAllowedUri: (url, ctx) =>
					/^(https?:|mailto:|\/|#)/i.test(url) && ctx.defaultValidate(url),
			},
			// Added separately below so the editor can extend it
			codeBlock: false,
		}),
		options.extendCodeBlock ? options.extendCodeBlock(codeBlock) : codeBlock,
		Image.configure({ allowBase64: false }),
		TaskList,
		TaskItem.configure({ nested: true }),
		Highlight,
		Mathematics,
	];
}
