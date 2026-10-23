import { Extension, type Editor, type Range } from "@tiptap/core";
import { ReactRenderer } from "@tiptap/react";
import { PluginKey } from "@tiptap/pm/state";
import { exitSuggestion, Suggestion } from "@tiptap/suggestion";
import { MERMAID_LANGUAGE } from "~/lib/editor/extensions";
import type { MediaKind } from "~/lib/media";
import { SlashMenu, type SlashMenuHandle, type SlashMenuProps } from "./slash-menu";

export type SlashItem = {
	title: string;
	description: string;
	/** Extra words that should match the query (e.g. "h1", "ul") */
	keywords: string[];
	/** Short glyph shown in the menu's icon tile */
	glyph: string;
	run: (editor: Editor, range: Range) => void;
};

type SlashCommandOptions = {
	/** Opens the file picker for one kind of media and inserts the uploads */
	pickMedia: (kind: MediaKind) => void;
	/** Asks for a YouTube/Vimeo link and inserts the embed */
	promptEmbed: (editor: Editor) => void;
};

function slashItems(options: SlashCommandOptions): SlashItem[] {
	const block = (editor: Editor, range: Range) => editor.chain().focus().deleteRange(range);
	return [
		{
			title: "Text",
			description: "Plain paragraph",
			keywords: ["paragraph", "p"],
			glyph: "¶",
			run: (editor, range) => block(editor, range).setParagraph().run(),
		},
		{
			title: "Heading 1",
			description: "Large section heading",
			keywords: ["h1", "title"],
			glyph: "H1",
			run: (editor, range) => block(editor, range).setHeading({ level: 1 }).run(),
		},
		{
			title: "Heading 2",
			description: "Medium section heading",
			keywords: ["h2", "subtitle"],
			glyph: "H2",
			run: (editor, range) => block(editor, range).setHeading({ level: 2 }).run(),
		},
		{
			title: "Heading 3",
			description: "Small section heading",
			keywords: ["h3"],
			glyph: "H3",
			run: (editor, range) => block(editor, range).setHeading({ level: 3 }).run(),
		},
		{
			title: "Bulleted list",
			description: "Simple bulleted list",
			keywords: ["ul", "unordered", "bullet"],
			glyph: "•",
			run: (editor, range) => block(editor, range).toggleBulletList().run(),
		},
		{
			title: "Numbered list",
			description: "List with numbering",
			keywords: ["ol", "ordered", "number"],
			glyph: "1.",
			run: (editor, range) => block(editor, range).toggleOrderedList().run(),
		},
		{
			title: "To-do list",
			description: "Track tasks with checkboxes",
			keywords: ["task", "todo", "checkbox", "check"],
			glyph: "☑",
			run: (editor, range) => block(editor, range).toggleTaskList().run(),
		},
		{
			title: "Quote",
			description: "Capture a quotation",
			keywords: ["blockquote", "citation"],
			glyph: "“",
			run: (editor, range) => block(editor, range).setBlockquote().run(),
		},
		{
			title: "Callout",
			description: "Highlighted note, tip or warning",
			keywords: ["note", "tip", "warning", "info", "alert", "admonition"],
			glyph: "ℹ",
			run: (editor, range) => block(editor, range).setCallout("note").run(),
		},
		{
			title: "Toggle",
			description: "Collapsible section",
			keywords: ["details", "collapse", "expand", "accordion", "fold", "spoiler"],
			glyph: "▸",
			// Created open (as in Notion) so Enter in the title moves into the body
			run: (editor, range) =>
				block(editor, range).setDetails().updateAttributes("details", { open: true }).run(),
		},
		{
			title: "Table",
			description: "Rows and columns",
			keywords: ["grid", "spreadsheet", "columns", "rows"],
			glyph: "▦",
			run: (editor, range) => block(editor, range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
		},
		{
			title: "Divider",
			description: "Visually separate sections",
			keywords: ["hr", "rule", "separator", "line"],
			glyph: "—",
			run: (editor, range) => block(editor, range).setHorizontalRule().run(),
		},
		{
			title: "Image",
			description: "Upload an image or GIF",
			keywords: ["picture", "photo", "gif", "upload", "media"],
			glyph: "▣",
			run: (editor, range) => {
				block(editor, range).run();
				options.pickMedia("image");
			},
		},
		{
			title: "Video",
			description: "Upload MP4, WebM or MOV (up to 500 MB)",
			keywords: ["movie", "clip", "mp4", "upload", "media"],
			glyph: "▶",
			run: (editor, range) => {
				block(editor, range).run();
				options.pickMedia("video");
			},
		},
		{
			title: "Audio",
			description: "Upload MP3, M4A, OGG or WAV (up to 50 MB)",
			keywords: ["sound", "music", "podcast", "mp3", "voice", "upload", "media"],
			glyph: "♪",
			run: (editor, range) => {
				block(editor, range).run();
				options.pickMedia("audio");
			},
		},
		{
			title: "YouTube / Vimeo",
			description: "Embed a video by link (loads on click)",
			keywords: ["embed", "youtube", "vimeo", "video", "link"],
			glyph: "⏵",
			run: (editor, range) => {
				block(editor, range).run();
				options.promptEmbed(editor);
			},
		},
		{
			title: "Showcase",
			description: "Steps of text beside pinned images or video",
			keywords: ["scrollytelling", "steps", "sticky", "pinned", "story", "gallery", "features"],
			glyph: "◧",
			run: (editor, range) => block(editor, range).insertShowcase().run(),
		},
		{
			title: "Code",
			description: "Code block with syntax highlighting",
			keywords: ["codeblock", "snippet", "pre", "```"],
			glyph: "</>",
			run: (editor, range) => block(editor, range).setCodeBlock({ language: "typescript" }).run(),
		},
		{
			title: "Diagram",
			description: "Mermaid flowchart or sequence diagram",
			keywords: ["mermaid", "chart", "flow", "graph"],
			glyph: "⧉",
			run: (editor, range) =>
				block(editor, range)
					.setCodeBlock({ language: MERMAID_LANGUAGE })
					.insertContent("graph TD\n  A[Start] --> B[End]")
					.run(),
		},
		{
			title: "Math block",
			description: "Display equation (LaTeX)",
			keywords: ["latex", "equation", "katex", "formula", "$$"],
			glyph: "∑",
			run: (editor, range) => {
				const latex = window.prompt("LaTeX", "E = mc^2");
				const chain = block(editor, range);
				// Explicit pos: the math commands otherwise read editor.state
				// (pre-deleteRange) instead of the chain's transaction
				if (latex) chain.insertBlockMath({ latex, pos: range.from });
				chain.run();
			},
		},
		{
			title: "Inline math",
			description: "Equation within a sentence",
			keywords: ["latex", "katex", "$"],
			glyph: "x²",
			run: (editor, range) => {
				const latex = window.prompt("LaTeX", "x^2");
				const chain = block(editor, range);
				if (latex) chain.insertInlineMath({ latex, pos: range.from });
				chain.run();
			},
		},
	];
}

function matches(item: SlashItem, query: string): boolean {
	const q = query.trim().toLowerCase();
	if (!q) return true;
	return [item.title, ...item.keywords].some((text) => text.toLowerCase().includes(q));
}

/** Notion-style "/" menu for inserting blocks. */
export const SlashCommand = Extension.create<SlashCommandOptions>({
	name: "slashCommand",

	addOptions() {
		return { pickMedia: () => {}, promptEmbed: () => {} };
	},

	addProseMirrorPlugins() {
		const all = slashItems(this.options);
		const pluginKey = new PluginKey("slashCommand");
		return [
			Suggestion<SlashItem, SlashItem>({
				pluginKey,
				editor: this.editor,
				char: "/",
				// Multi-word queries ("heading 2") keep the menu open…
				allowSpaces: true,
				// Not inside code (a "/" there is just a character)
				allow: ({ editor }) => !editor.isActive("codeBlock"),
				items: ({ query }) => all.filter((item) => matches(item, query)),
				command: ({ editor, range, props }) => props.run(editor, range),
				render: () => {
					let renderer: ReactRenderer<SlashMenuHandle, SlashMenuProps> | null = null;
					let unmount: (() => void) | undefined;
					return {
						onStart: (props) => {
							renderer = new ReactRenderer(SlashMenu, { props, editor: props.editor });
							unmount = props.mount(renderer.element as HTMLElement);
						},
						onUpdate: (props) => {
							// …but once a spaced query matches nothing, it's just prose: close.
							// (`loading` first: items are empty until items() resolves.)
							if (!props.loading && props.items.length === 0 && props.query.includes(" ")) {
								exitSuggestion(props.editor.view, pluginKey);
								return;
							}
							renderer?.updateProps(props);
						},
						onKeyDown: (props) => {
							if (props.event.key === "Escape") return false;
							return renderer?.ref?.onKeyDown(props) ?? false;
						},
						onExit: () => {
							unmount?.();
							renderer?.destroy();
							renderer = null;
						},
					};
				},
			}),
		];
	},
});
