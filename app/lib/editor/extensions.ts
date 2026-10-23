import type { Extensions, Node } from "@tiptap/core";
import { CodeBlock } from "@tiptap/extension-code-block";
import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Mathematics } from "@tiptap/extension-mathematics";
import { StarterKit } from "@tiptap/starter-kit";
import { Callout, Tables, Toggle, ToggleContent, ToggleSummary } from "./block-nodes";
import { Audio, MediaImage, Video, VideoEmbed } from "./media-nodes";
import { Showcase, ShowcaseStep } from "./showcase-nodes";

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

/** Nodes the editor may extend (node views only; never names or attributes). */
type ExtendableNode = "codeBlock" | "video" | "audio" | "videoEmbed" | "callout" | "showcase" | "showcaseStep";

type ContentExtensionOptions = {
	/** Browser-only: add node views without changing the schema. */
	extend?: Partial<Record<ExtendableNode, (base: Node) => Node>>;
};

const baseNodes: Record<ExtendableNode, Node> = {
	codeBlock: CodeBlock.configure({ defaultLanguage: "plaintext" }),
	video: Video,
	audio: Audio,
	videoEmbed: VideoEmbed,
	callout: Callout,
	showcase: Showcase,
	showcaseStep: ShowcaseStep,
};

export function contentExtensions(options: ContentExtensionOptions = {}): Extensions {
	const node = (name: ExtendableNode) => options.extend?.[name]?.(baseNodes[name]) ?? baseNodes[name];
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
		node("codeBlock"),
		MediaImage.configure({ allowBase64: false }),
		node("video"),
		node("audio"),
		node("videoEmbed"),
		node("callout"),
		node("showcase"),
		node("showcaseStep"),
		Toggle,
		ToggleSummary,
		ToggleContent,
		Tables,
		TaskList,
		TaskItem.configure({ nested: true }),
		Highlight,
		Mathematics,
	];
}
