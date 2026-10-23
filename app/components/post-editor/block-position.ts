import type { Editor } from "@tiptap/core";

export type HandleBlock = { pos: number; size: number; type: string };

/** Top-level block next to an on-screen point (the drag handle's row). */
export function blockAtHandle(editor: Editor, handle: HTMLElement): HandleBlock | null {
	const rect = handle.getBoundingClientRect();
	const editorRect = editor.view.dom.getBoundingClientRect();
	const hit = editor.view.posAtCoords({ left: editorRect.left + 8, top: rect.top + rect.height / 2 });
	if (!hit) return null;
	const $pos = editor.state.doc.resolve(hit.pos);
	if ($pos.depth === 0) {
		const node = editor.state.doc.nodeAt(hit.pos);
		return node ? { pos: hit.pos, size: node.nodeSize, type: node.type.name } : null;
	}
	const node = $pos.node(1);
	return { pos: $pos.before(1), size: node.nodeSize, type: node.type.name };
}

/**
 * The drag handle's "+": opens the "/" menu on a new line under the block the
 * handle sits beside.
 */
export function addBlockBelow(editor: Editor, handle: HTMLElement) {
	const block = blockAtHandle(editor, handle);
	if (!block) return;
	const after = block.pos + block.size;
	editor
		.chain()
		.insertContentAt(after, { type: "paragraph", content: [{ type: "text", text: "/" }] })
		.focus(after + 2)
		.run();
}
