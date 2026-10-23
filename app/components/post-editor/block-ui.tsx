import type { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { NodeViewContent, NodeViewWrapper, useEditorState, type ReactNodeViewProps } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { useEffect, useRef } from "react";
import { CALLOUT_LABELS, CALLOUT_TONES, calloutTone } from "~/lib/editor/block-nodes";
import type { HandleBlock } from "./block-position";

// ---------- Callout ----------

/** Callout body is editable; the icon is a tone picker (cycles on click). */
export function CalloutView({ node, updateAttributes }: ReactNodeViewProps) {
	const tone = calloutTone(node.attrs.tone);
	const next = CALLOUT_TONES[(CALLOUT_TONES.indexOf(tone) + 1) % CALLOUT_TONES.length];
	return (
		<NodeViewWrapper as="aside" className="callout" data-tone={tone}>
			<button
				type="button"
				contentEditable={false}
				onClick={() => updateAttributes({ tone: next })}
				title={`${CALLOUT_LABELS[tone].label} — click for ${CALLOUT_LABELS[next].label.toLowerCase()}`}
				aria-label={`Callout tone: ${CALLOUT_LABELS[tone].label}. Change to ${CALLOUT_LABELS[next].label}`}
				className="callout-icon cursor-pointer"
			>
				{CALLOUT_LABELS[tone].icon}
			</button>
			<NodeViewContent className="callout-body" />
		</NodeViewWrapper>
	);
}

// ---------- Table toolbar ----------

const tableActions: { label: string; title: string; run: (editor: Editor) => boolean; danger?: boolean }[] = [
	{ label: "+ Row", title: "Add row below", run: (e) => e.chain().focus().addRowAfter().run() },
	{ label: "+ Col", title: "Add column right", run: (e) => e.chain().focus().addColumnAfter().run() },
	{ label: "− Row", title: "Delete row", run: (e) => e.chain().focus().deleteRow().run() },
	{ label: "− Col", title: "Delete column", run: (e) => e.chain().focus().deleteColumn().run() },
	{ label: "Header", title: "Toggle header row", run: (e) => e.chain().focus().toggleHeaderRow().run() },
	{ label: "Delete", title: "Delete table", run: (e) => e.chain().focus().deleteTable().run(), danger: true },
];

/** Row/column controls while the cursor is inside a table. */
export function TableToolbar({ editor }: { editor: Editor }) {
	return (
		<BubbleMenu
			editor={editor}
			pluginKey="tableToolbar"
			shouldShow={({ editor: current }) => current.isActive("table")}
			options={{ placement: "top-start" }}
			className="editor-popover flex items-center gap-0.5 p-1"
		>
			{tableActions.map(({ label, title, run, danger }) => (
				<button
					key={label}
					type="button"
					title={title}
					onMouseDown={(event) => event.preventDefault()}
					onClick={() => run(editor)}
					className={`editor-tool px-2 text-xs ${danger ? "text-rose-600 dark:text-rose-400" : ""}`}
				>
					{label}
				</button>
			))}
		</BubbleMenu>
	);
}

// ---------- Block menu (grip click) ----------

type TurnInto = { label: string; run: (editor: Editor) => void };

/** Conversions offered for text blocks. Each runs with the cursor inside the block. */
const TURN_INTO: TurnInto[] = [
	{ label: "Text", run: (e) => e.chain().focus().clearNodes().setParagraph().run() },
	{ label: "Heading 1", run: (e) => e.chain().focus().clearNodes().setHeading({ level: 1 }).run() },
	{ label: "Heading 2", run: (e) => e.chain().focus().clearNodes().setHeading({ level: 2 }).run() },
	{ label: "Heading 3", run: (e) => e.chain().focus().clearNodes().setHeading({ level: 3 }).run() },
	{ label: "Bulleted list", run: (e) => e.chain().focus().clearNodes().toggleBulletList().run() },
	{ label: "Numbered list", run: (e) => e.chain().focus().clearNodes().toggleOrderedList().run() },
	{ label: "To-do list", run: (e) => e.chain().focus().clearNodes().toggleTaskList().run() },
	{ label: "Quote", run: (e) => e.chain().focus().clearNodes().setBlockquote().run() },
	{ label: "Callout", run: (e) => e.chain().focus().clearNodes().setCallout("note").run() },
	{ label: "Code", run: (e) => e.chain().focus().clearNodes().setCodeBlock().run() },
];

/** Node types whose text can be converted with TURN_INTO. */
const TEXT_BLOCKS = new Set(["paragraph", "heading", "blockquote", "bulletList", "orderedList", "taskList", "codeBlock", "callout"]);

export type BlockMenuTarget = HandleBlock & { top: number; left: number };

/**
 * Notion's "⋮⋮" menu: turn into, duplicate, delete. Opened by clicking the
 * grip (dragging it still moves the block).
 */
export function BlockMenu({
	editor,
	target,
	onClose,
}: {
	editor: Editor;
	target: BlockMenuTarget;
	onClose: () => void;
}) {
	const menuRef = useRef<HTMLDivElement>(null);
	// Re-render when the document changes so a stale target can't be acted on
	useEditorState({ editor, selector: ({ editor: current }) => current.state.doc.content.size });

	useEffect(() => {
		menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
		const onPointer = (event: PointerEvent) => {
			if (!menuRef.current?.contains(event.target as globalThis.Node)) onClose();
		};
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		document.addEventListener("pointerdown", onPointer);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("pointerdown", onPointer);
			document.removeEventListener("keydown", onKey);
		};
	}, [onClose]);

	const node = editor.state.doc.nodeAt(target.pos);
	if (!node) return null;
	const isText = TEXT_BLOCKS.has(node.type.name);

	function act(run: () => void) {
		run();
		onClose();
	}

	function turnInto(option: TurnInto) {
		// Put the cursor inside the block, then convert it
		editor.commands.setTextSelection(TextSelection.near(editor.state.doc.resolve(target.pos + 1)).from);
		option.run(editor);
	}

	function duplicate() {
		const current = editor.state.doc.nodeAt(target.pos);
		if (!current) return;
		const after = target.pos + current.nodeSize;
		editor.chain().insertContentAt(after, current.toJSON()).run();
		editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, after)));
		editor.commands.focus();
	}

	function remove() {
		const current = editor.state.doc.nodeAt(target.pos);
		if (!current) return;
		editor.chain().focus().deleteRange({ from: target.pos, to: target.pos + current.nodeSize }).run();
	}

	return (
		<div
			ref={menuRef}
			role="menu"
			aria-label="Block actions"
			className="editor-popover fixed w-52 p-1"
			style={{ top: target.top, left: target.left }}
		>
			{isText && (
				<>
					<p className="px-2 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-neutral-400">
						Turn into
					</p>
					<div className="max-h-56 overflow-y-auto">
						{TURN_INTO.map((option) => (
							<button
								key={option.label}
								type="button"
								role="menuitem"
								onClick={() => act(() => turnInto(option))}
								className="block-menu-item"
							>
								{option.label}
							</button>
						))}
					</div>
					<div className="my-1 h-px bg-neutral-100 dark:bg-neutral-800" />
				</>
			)}
			<button type="button" role="menuitem" onClick={() => act(duplicate)} className="block-menu-item">
				Duplicate
			</button>
			<button
				type="button"
				role="menuitem"
				onClick={() => act(remove)}
				className="block-menu-item text-rose-600 dark:text-rose-400"
			>
				Delete
			</button>
		</div>
	);
}
