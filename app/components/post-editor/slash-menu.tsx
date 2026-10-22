import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { SlashItem } from "./slash-command";

export type SlashMenuHandle = { onKeyDown: (props: SuggestionKeyDownProps) => boolean };

export type SlashMenuProps = SuggestionProps<SlashItem, SlashItem> & { ref?: Ref<SlashMenuHandle> };

export function SlashMenu({ items, command, ref }: SlashMenuProps) {
	const [selected, setSelected] = useState(0);
	const listRef = useRef<HTMLDivElement>(null);
	// Reset the highlight whenever the filtered list changes
	const [lastItems, setLastItems] = useState(items);
	if (lastItems !== items) {
		setLastItems(items);
		setSelected(0);
	}

	useEffect(() => {
		listRef.current
			?.querySelector<HTMLElement>(`[data-index="${selected}"]`)
			?.scrollIntoView({ block: "nearest" });
	}, [selected]);

	useImperativeHandle(ref, () => ({
		onKeyDown: ({ event }) => {
			if (items.length === 0) return false;
			if (event.key === "ArrowDown") {
				setSelected((index) => (index + 1) % items.length);
				return true;
			}
			if (event.key === "ArrowUp") {
				setSelected((index) => (index - 1 + items.length) % items.length);
				return true;
			}
			if (event.key === "Enter" || event.key === "Tab") {
				const item = items[selected];
				if (item) command(item);
				return true;
			}
			return false;
		},
	}));

	return (
		<div
			ref={listRef}
			role="listbox"
			aria-label="Insert block"
			className="editor-popover max-h-80 w-72 overflow-y-auto p-1"
		>
			{items.length === 0 ? (
				<p className="px-3 py-2 text-sm text-neutral-400">No matching blocks</p>
			) : (
				items.map((item, index) => (
					<button
						key={item.title}
						type="button"
						role="option"
						aria-selected={index === selected}
						data-index={index}
						onMouseEnter={() => setSelected(index)}
						// mousedown, not click: keep editor focus/selection intact
						onMouseDown={(event) => {
							event.preventDefault();
							command(item);
						}}
						className={`flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left ${
							index === selected ? "bg-neutral-100 dark:bg-neutral-800" : ""
						}`}
					>
						<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-neutral-200 bg-white font-mono text-xs text-neutral-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
							{item.glyph}
						</span>
						<span className="min-w-0">
							<span className="block text-sm font-medium text-neutral-900 dark:text-neutral-100">
								{item.title}
							</span>
							<span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">
								{item.description}
							</span>
						</span>
					</button>
				))
			)}
		</div>
	);
}
