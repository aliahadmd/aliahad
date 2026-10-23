import { Node, type JSONContent, type MarkdownRendererHelpers } from "@tiptap/core";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { TableKit } from "@tiptap/extension-table";

/**
 * Structural blocks: callout, toggle (details), table. Schema only; the
 * editor adds node views and ~/lib/editor/render.server handles the public
 * HTML (toggles stay native <details>, so they work without JavaScript).
 */

export const CALLOUT_TONES = ["note", "tip", "warning", "danger"] as const;
export type CalloutTone = (typeof CALLOUT_TONES)[number];

export const CALLOUT_LABELS: Record<CalloutTone, { label: string; icon: string }> = {
	note: { label: "Note", icon: "ℹ" },
	tip: { label: "Tip", icon: "✦" },
	warning: { label: "Warning", icon: "!" },
	danger: { label: "Danger", icon: "✕" },
};

/** GitHub alert keyword for each tone (markdown export). */
const GITHUB_ALERT: Record<CalloutTone, string> = {
	note: "NOTE",
	tip: "TIP",
	warning: "WARNING",
	danger: "CAUTION",
};

export function calloutTone(value: unknown): CalloutTone {
	return CALLOUT_TONES.includes(value as CalloutTone) ? (value as CalloutTone) : "note";
}

function quoteLines(markdown: string): string {
	return markdown
		.split("\n")
		.map((line) => (line.trim() === "" ? ">" : `> ${line}`))
		.join("\n");
}

declare module "@tiptap/core" {
	interface Commands<ReturnType> {
		callout: {
			/** Wraps the current block(s) in a callout of the given tone. */
			setCallout: (tone?: CalloutTone) => ReturnType;
		};
	}
}

/** Notion-style highlighted note: a tone (icon + color) around ordinary blocks. */
export const Callout = Node.create({
	name: "callout",
	group: "block",
	content: "block+",
	defining: true,

	addAttributes() {
		return {
			tone: {
				default: "note",
				parseHTML: (element) => calloutTone(element.getAttribute("data-tone")),
				renderHTML: (attributes) => ({ "data-tone": calloutTone(attributes.tone) }),
			},
		};
	},

	parseHTML() {
		return [{ tag: 'aside[data-type="callout"]' }];
	},

	renderHTML({ HTMLAttributes }) {
		return ["aside", { ...HTMLAttributes, "data-type": "callout" }, 0];
	},

	addCommands() {
		return {
			setCallout:
				(tone = "note") =>
				({ commands }) =>
					commands.wrapIn(this.name, { tone }),
		};
	},

	renderMarkdown: (node: JSONContent, helpers: MarkdownRendererHelpers) => {
		const body = helpers.renderChildren(node.content ?? [], "\n\n");
		return quoteLines(`[!${GITHUB_ALERT[calloutTone(node.attrs?.tone)]}]\n${body}`);
	},
});

/** Toggle = native <details>; markdown export as GitHub-flavored HTML. */
export const Toggle = Details.extend({
	renderMarkdown: (node: JSONContent, helpers: MarkdownRendererHelpers) =>
		`<details>\n${helpers.renderChildren(node.content ?? [], "\n\n")}\n\n</details>`,
}).configure({ persist: true });

export const ToggleSummary = DetailsSummary.extend({
	renderMarkdown: (node: JSONContent, helpers: MarkdownRendererHelpers) =>
		`<summary>${helpers.renderChildren(node.content ?? [])}</summary>`,
});

export const ToggleContent = DetailsContent.extend({
	renderMarkdown: (node: JSONContent, helpers: MarkdownRendererHelpers) =>
		helpers.renderChildren(node.content ?? [], "\n\n"),
});

/** Tables: header row + resizable columns in the editor (widths aren't published). */
export const Tables = TableKit.configure({ table: { resizable: true } });
