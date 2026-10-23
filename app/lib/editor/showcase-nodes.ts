import { Node, type JSONContent, type MarkdownRendererHelpers } from "@tiptap/core";

/**
 * Showcase: a scrollytelling block of steps, each pairing an image or video
 * with rich text. On wide screens the media column stays pinned while the
 * text scrolls and the media crossfades step by step; on phones, without
 * JavaScript and in feeds the steps simply stack. Schema only: the editor
 * adds node views, ~/lib/editor/render.server produces the public HTML and
 * PostBody wires up the pinned column.
 */

export const SHOWCASE_MEDIA_KINDS = ["image", "video"] as const;
export type ShowcaseMediaKind = (typeof SHOWCASE_MEDIA_KINDS)[number];

export function showcaseMediaKind(value: unknown): ShowcaseMediaKind {
	return value === "video" ? "video" : "image";
}

/** Attribute that lives only in the document (not rendered by default HTML). */
const attr = <T>(defaultValue: T) => ({ default: defaultValue, rendered: false });

/** Blocks allowed in a step's text (no media, tables or nested showcases). */
const STEP_CONTENT = "(paragraph | heading | bulletList | orderedList | taskList | blockquote | callout)+";

/** A new step: no media yet, one empty paragraph. */
export function emptyShowcaseStep(): JSONContent {
	return { type: "showcaseStep", content: [{ type: "paragraph" }] };
}

declare module "@tiptap/core" {
	interface Commands<ReturnType> {
		showcase: {
			/** Inserts a showcase with one empty step at the selection. */
			insertShowcase: () => ReturnType;
		};
	}
}

export const Showcase = Node.create({
	name: "showcase",
	group: "block",
	content: "showcaseStep+",
	defining: true,
	isolating: true,
	draggable: true,

	parseHTML() {
		return [{ tag: 'section[data-type="showcase"]' }];
	},

	renderHTML() {
		return ["section", { "data-type": "showcase" }, 0];
	},

	addCommands() {
		return {
			insertShowcase:
				() =>
				({ commands }) =>
					commands.insertContent({ type: this.name, content: [emptyShowcaseStep()] }),
		};
	},

	renderMarkdown: (node: JSONContent, helpers: MarkdownRendererHelpers) =>
		helpers.renderChildren(node.content ?? [], "\n\n"),
});

export const ShowcaseStep = Node.create({
	name: "showcaseStep",
	content: STEP_CONTENT,
	defining: true,
	isolating: true,

	addAttributes() {
		return {
			kind: attr<ShowcaseMediaKind>("image"),
			src: attr<string | null>(null),
			alt: attr(""),
			poster: attr<string | null>(null),
			width: attr<number | null>(null),
			height: attr<number | null>(null),
		};
	},

	parseHTML() {
		return [{ tag: 'div[data-type="showcase-step"]' }];
	},

	renderHTML() {
		return ["div", { "data-type": "showcase-step" }, 0];
	},

	// Media first, then the step's text (the order the steps are read in)
	renderMarkdown: (node: JSONContent, helpers: MarkdownRendererHelpers) => {
		const { kind, src, alt } = node.attrs ?? {};
		const media = !src ? "" : kind === "video" ? `[▶ ${alt || "Video"}](${src})\n\n` : `![${alt ?? ""}](${src})\n\n`;
		return `${media}${helpers.renderChildren(node.content ?? [], "\n\n")}`;
	},
});
