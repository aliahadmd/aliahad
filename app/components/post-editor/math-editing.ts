import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

function editMath(editor: Editor, kind: "inlineMath" | "blockMath", latex: string, pos: number) {
	const next = window.prompt("LaTeX (empty removes it)", latex);
	if (next === null) return;
	const chain = editor.chain().setNodeSelection(pos);
	if (kind === "inlineMath") {
		(next ? chain.updateInlineMath({ latex: next, pos }) : chain.deleteInlineMath({ pos })).run();
	} else {
		(next ? chain.updateBlockMath({ latex: next, pos }) : chain.deleteBlockMath({ pos })).run();
	}
}

/**
 * KaTeX nodes are atoms (no cursor inside), so clicking one opens a LaTeX
 * prompt; an empty answer deletes it.
 */
export const MathEditing = Extension.create({
	name: "mathEditing",

	addProseMirrorPlugins() {
		const editor = this.editor;
		return [
			new Plugin({
				key: new PluginKey("mathEditing"),
				props: {
					handleClickOn(_view, _pos, node, nodePos, _event, direct) {
						const kind = node.type.name;
						if (!direct || (kind !== "inlineMath" && kind !== "blockMath")) return false;
						editMath(editor, kind, String(node.attrs.latex ?? ""), nodePos);
						return true;
					},
				},
			}),
		];
	},
});
