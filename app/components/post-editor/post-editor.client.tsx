import type { Node as TiptapNode } from "@tiptap/core";
import { DragHandle } from "@tiptap/extension-drag-handle-react";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import {
	EditorContent,
	NodeViewContent,
	NodeViewWrapper,
	ReactNodeViewRenderer,
	useEditor,
	useEditorState,
	type Editor,
	type ReactNodeViewProps,
} from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { BubbleMenu } from "@tiptap/react/menus";
import { useCallback, useId, useState, type ComponentType } from "react";
import { CODE_LANGUAGES, contentExtensions, normalizeCodeLanguage } from "~/lib/editor/extensions";
import { storedContent, type StoredContent } from "~/lib/editor/format";
import { acceptFor, type MediaKind } from "~/lib/media";
import { MathEditing } from "./math-editing";
import {
	IDLE_UPLOAD,
	insertUploadedMedia,
	insertVideoEmbed,
	MediaPaste,
	type UploadState,
} from "./media-upload";
import { AudioView, VideoEmbedView, VideoView } from "./media-views";
import { addBlockBelow, blockAtHandle } from "./block-position";
import { BlockMenu, CalloutView, TableToolbar, type BlockMenuTarget } from "./block-ui";
import { SlashCommand } from "./slash-command";
// The editor renders math with KaTeX too; without its CSS the MathML fallback shows
import "katex/dist/katex.min.css";

export type PostEditorHandle = {
	/** Markdown export of the current document (stored alongside the JSON). */
	getMarkdown: () => string;
};

export type PostEditorProps = {
	/** The stored document, or null for a legacy markdown-only post */
	initialContent: StoredContent | null;
	/** Legacy markdown, converted into the editor when initialContent is null */
	legacyMarkdown: string;
		onChange: (content: StoredContent) => void;
	onReady?: (handle: PostEditorHandle) => void;
		/**
	 * The document as loaded, and again after any change the editor makes on
	 * its own (markdown import, the trailing paragraph plugin…), so the form
	 * treats those as the clean baseline rather than as edits.
	 */
	onNormalized?: (content: StoredContent) => void;
};

/** Code blocks get a language picker; the schema (and server render) is unchanged. */
function CodeBlockView({ node, updateAttributes }: ReactNodeViewProps) {
		const language = normalizeCodeLanguage(node.attrs.language);
	return (
		<NodeViewWrapper className="editor-code-block">
			<select
				contentEditable={false}
								value={language}
				onChange={(event) => updateAttributes({ language: event.target.value })}
				aria-label="Code language"
				className="editor-code-language"
			>
				{Object.entries(CODE_LANGUAGES).map(([value, label]) => (
					<option key={value} value={value}>
						{label}
					</option>
				))}
			</select>
			<pre>
				<NodeViewContent<"code"> as="code" />
			</pre>
		</NodeViewWrapper>
	);
}

const markButtons = [
	{ name: "bold", label: "B", title: "Bold (⌘B)", className: "font-bold" },
	{ name: "italic", label: "i", title: "Italic (⌘I)", className: "italic font-serif" },
	{ name: "underline", label: "U", title: "Underline (⌘U)", className: "underline" },
	{ name: "strike", label: "S", title: "Strikethrough", className: "line-through" },
	{ name: "code", label: "</>", title: "Inline code (⌘E)", className: "font-mono text-[11px]" },
	{ name: "highlight", label: "H", title: "Highlight", className: "bg-amber-200/70 px-0.5 dark:bg-amber-500/30" },
] as const;

type MarkName = (typeof markButtons)[number]["name"];

function toggleMark(editor: Editor, name: MarkName) {
	const chain = editor.chain().focus();
	const commands = {
		bold: () => chain.toggleBold(),
		italic: () => chain.toggleItalic(),
		underline: () => chain.toggleUnderline(),
		strike: () => chain.toggleStrike(),
		code: () => chain.toggleCode(),
		highlight: () => chain.toggleHighlight(),
	};
	commands[name]().run();
}

/** Floating toolbar for the current text selection (marks + link). */
function SelectionToolbar({ editor }: { editor: Editor }) {
	const active = useEditorState({
		editor,
		selector: ({ editor: current }) => ({
			marks: Object.fromEntries(markButtons.map(({ name }) => [name, current.isActive(name)])) as Record<
				MarkName,
				boolean
			>,
			link: current.isActive("link"),
			href: String(current.getAttributes("link").href ?? ""),
		}),
	});
	const [linkDraft, setLinkDraft] = useState<string | null>(null);

	function applyLink() {
		const href = (linkDraft ?? "").trim();
		const chain = editor.chain().focus().extendMarkRange("link");
		if (href) chain.setLink({ href }).run();
		else chain.unsetLink().run();
		setLinkDraft(null);
	}

	return (
		<BubbleMenu
			editor={editor}
			// Text selections only: never for selected blocks (media, embeds,
			// math) and not inside code blocks
			shouldShow={({ editor: current, from, to }) =>
				from !== to && current.state.selection instanceof TextSelection && !current.isActive("codeBlock")
			}
			className="editor-popover flex items-center gap-0.5 p-1"
		>
			{linkDraft === null ? (
				<>
					{markButtons.map(({ name, label, title, className }) => (
						<button
							key={name}
							type="button"
							title={title}
							aria-label={title}
							aria-pressed={active.marks[name]}
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => toggleMark(editor, name)}
							className={`editor-tool ${active.marks[name] ? "is-active" : ""}`}
						>
							<span className={className}>{label}</span>
						</button>
					))}
					<span className="mx-0.5 h-5 w-px bg-neutral-200 dark:bg-neutral-700" aria-hidden="true" />
					<button
						type="button"
						title="Link (⌘K)"
						aria-label="Link"
						aria-pressed={active.link}
						onMouseDown={(event) => event.preventDefault()}
						onClick={() => setLinkDraft(active.href)}
						className={`editor-tool px-2 text-xs ${active.link ? "is-active" : ""}`}
					>
						Link
					</button>
				</>
			) : (
				<form
					onSubmit={(event) => {
						event.preventDefault();
						applyLink();
					}}
					className="flex items-center gap-1"
				>
					<input
						autoFocus
						type="url"
						value={linkDraft}
						onChange={(event) => setLinkDraft(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Escape") {
								event.preventDefault();
								setLinkDraft(null);
								editor.commands.focus();
							}
						}}
						placeholder="https://… (empty removes)"
						aria-label="Link URL"
						className="w-56 rounded bg-transparent px-2 py-1 text-sm outline-none"
					/>
					<button type="submit" className="editor-tool px-2 text-xs">
						Apply
					</button>
				</form>
			)}
		</BubbleMenu>
	);
}

const WORDS_PER_MINUTE = 230;

/** "1,240 words · 6 min read" under the editor. */
function WordCount({ editor }: { editor: Editor }) {
	const words = useEditorState({
		editor,
		selector: ({ editor: current }) => current.storage.characterCount.words() as number,
	});
	if (!words) return null;
	const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
	return (
		<p className="mt-2 text-right font-mono text-[11px] text-neutral-400 tabular-nums">
			{words.toLocaleString()} words · {minutes} min read
		</p>
	);
}

/** Wraps a schema node with a React node view (editor-only; schema unchanged). */
function withView(component: ComponentType<ReactNodeViewProps>) {
	return (base: TiptapNode) =>
		base.extend({
			addNodeView() {
				return ReactNodeViewRenderer(component);
			},
		});
}

export default function PostEditor({
	initialContent,
	legacyMarkdown,
	onChange,
	onReady,
	onNormalized,
}: PostEditorProps) {
	const [upload, setUpload] = useState<UploadState>(IDLE_UPLOAD);
	const [blockMenu, setBlockMenu] = useState<BlockMenuTarget | null>(null);
	const fileInputId = useId();

	/** One hidden input, re-targeted per kind (its `accept` follows the command). */
	function pickMedia(kind: MediaKind) {
		const input = document.getElementById(fileInputId) as HTMLInputElement | null;
		if (!input) return;
		input.accept = acceptFor(kind);
		input.multiple = kind === "image";
		input.click();
	}

	const editor = useEditor({
		// Rendered client-side only (behind the hydration gate)
		immediatelyRender: false,
		extensions: [
			...contentExtensions({
				extend: {
					codeBlock: withView(CodeBlockView),
					video: withView(VideoView),
					audio: withView(AudioView),
					videoEmbed: withView(VideoEmbedView),
					callout: withView(CalloutView),
				},
			}),
			Markdown,
			MathEditing,
			CharacterCount,
			Placeholder.configure({
				placeholder: ({ node }) =>
					node.type.name === "heading" ? `Heading ${node.attrs.level}` : "Type '/' for commands…",
			}),
			SlashCommand.configure({
				pickMedia,
				promptEmbed: (target) => {
					const url = window.prompt("YouTube or Vimeo link")?.trim();
					if (url) void insertVideoEmbed(target, url, setUpload);
				},
			}),
			MediaPaste.configure({ onStateChange: setUpload }),
		],
		...(initialContent
			? { content: initialContent.doc }
			: { content: legacyMarkdown, contentType: "markdown" as const }),
		editorProps: {
			attributes: {
				"aria-label": "Post content",
				class:
					"prose prose-neutral max-w-none min-h-[60vh] pb-24 focus:outline-none dark:prose-invert prose-headings:font-semibold",
			},
		},
		onCreate: ({ editor: created }) => {
			onReady?.({ getMarkdown: () => created.getMarkdown() });
			onNormalized?.(storedContent(created.getJSON()));
		},
		onUpdate: ({ editor: updated, transaction }) => {
			const content = storedContent(updated.getJSON());
			// A doc change that came only from appended transactions (plugins
			// normalizing the document) is not an edit by the author
			if (transaction.docChanged) onChange(content);
			else onNormalized?.(content);
		},
	});

	const closeBlockMenu = useCallback(() => setBlockMenu(null), []);

	if (!editor) return null;

	const busy = upload.pending > 0;

	return (
		<div className="post-editor relative">
			<DragHandle editor={editor} className="editor-drag-handle">
				<button
					type="button"
					aria-label="Add block below"
					title="Add block below"
					onClick={(event) => addBlockBelow(editor, event.currentTarget)}
					className="editor-handle-button"
				>
					<svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
						<path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
					</svg>
				</button>
				<button
					type="button"
					aria-label="Block actions (drag to move)"
					title="Click for actions · drag to move"
					aria-haspopup="menu"
					onClick={(event) => {
						const block = blockAtHandle(editor, event.currentTarget);
						const rect = event.currentTarget.getBoundingClientRect();
						setBlockMenu(block ? { ...block, top: rect.bottom + 4, left: rect.left } : null);
					}}
					className="editor-handle-button cursor-grab"
				>
					<svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
						{[4, 8, 12].flatMap((y) =>
							[6, 10].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.1" fill="currentColor" />),
						)}
					</svg>
				</button>
			</DragHandle>

			<SelectionToolbar editor={editor} />
			<TableToolbar editor={editor} />
			<EditorContent editor={editor} />
			{blockMenu && <BlockMenu editor={editor} target={blockMenu} onClose={closeBlockMenu} />}
			<WordCount editor={editor} />

			<input
				id={fileInputId}
				type="file"
				hidden
				onChange={(event) => {
					const files = [...(event.target.files ?? [])];
					event.target.value = "";
					if (files.length > 0) void insertUploadedMedia(editor, files, setUpload);
				}}
			/>

			{(busy || upload.error) && (
				<div
					role="status"
					className="sticky bottom-16 z-10 mt-2 rounded-md border border-neutral-200 bg-white/95 px-3 py-2 text-xs shadow-sm backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-900/95"
				>
					{busy ? (
						<>
							<div className="flex items-center justify-between gap-3 text-neutral-600 dark:text-neutral-300">
																<span className="truncate">
									{upload.message ?? `Uploading ${upload.label ?? "file"}`}
									{upload.pending > 1 ? ` (+${upload.pending - 1} more)` : ""}
								</span>
								{upload.progress !== null && (
									<span className="font-mono tabular-nums">{Math.round(upload.progress * 100)}%</span>
								)}
							</div>
							{upload.progress !== null && (
								<div className="mt-1.5 h-1 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
									<div
										className="h-full bg-neutral-900 transition-[width] duration-200 dark:bg-neutral-100"
										style={{ width: `${Math.round(upload.progress * 100)}%` }}
									/>
								</div>
							)}
						</>
					) : (
						<div className="flex items-center justify-between gap-3">
							<span className="text-rose-600 dark:text-rose-400">{upload.error}</span>
							<button
								type="button"
								onClick={() => setUpload(IDLE_UPLOAD)}
								className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
							>
								Dismiss
							</button>
						</div>
					)}
				</div>
			)}
		</div>
	);
}
