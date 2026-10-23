import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { useId, useState } from "react";
import { emptyShowcaseStep, showcaseMediaKind } from "~/lib/editor/showcase-nodes";
import { acceptFor } from "~/lib/media";
import { uploadShowcaseMedia } from "./media-upload";

/**
 * Editor views for the showcase block. The editor shows steps side by side
 * (text | media) without pinning; the public page does the scrollytelling.
 */

const ACCEPT = `${acceptFor("image")},${acceptFor("video")}`;

const toolClass =
	"rounded px-2 py-1 text-xs font-medium text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100";

export function ShowcaseView({ editor, node, getPos }: ReactNodeViewProps) {
	function addStep() {
		const pos = getPos();
		if (typeof pos !== "number") return;
		// Just inside the showcase's closing token, then into the new paragraph
		const end = pos + node.nodeSize - 1;
		editor
			.chain()
			.insertContentAt(end, emptyShowcaseStep())
			.focus(end + 2)
			.run();
	}

	return (
		<NodeViewWrapper
			as="section"
			data-type="showcase"
			className="my-8 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800"
		>
			<div contentEditable={false} className="not-prose mb-3 flex items-baseline justify-between gap-3 px-1">
				<span className="font-mono text-[11px] uppercase tracking-wide text-neutral-400">Showcase</span>
				<span className="text-xs text-neutral-400">On wide screens the media stays pinned while the text scrolls</span>
			</div>
			<NodeViewContent className="flex flex-col gap-3" />
			<button type="button" contentEditable={false} onClick={addStep} className={`${toolClass} not-prose mt-2`}>
				+ Add step
			</button>
		</NodeViewWrapper>
	);
}

export function ShowcaseStepView({ editor, node, getPos, updateAttributes }: ReactNodeViewProps) {
	const inputId = useId();
	const [progress, setProgress] = useState<number | null>(null);
	const [error, setError] = useState<string | null>(null);
	const { src, alt, poster } = node.attrs;
	const kind = showcaseMediaKind(node.attrs.kind);

	async function upload(file: File) {
		setError(null);
		setProgress(0);
		try {
			updateAttributes(await uploadShowcaseMedia(file, setProgress));
		} catch (uploadError) {
			setError(uploadError instanceof Error ? uploadError.message : "Upload failed");
		} finally {
			setProgress(null);
		}
	}

	function removeStep() {
		const pos = getPos();
		if (typeof pos !== "number") return;
		const $pos = editor.state.doc.resolve(pos);
		// The last step takes the whole showcase with it (a showcase needs one)
		if ($pos.parent.childCount > 1) {
			editor.chain().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
		} else {
			editor.chain().deleteRange({ from: $pos.before(), to: $pos.after() }).run();
		}
	}

	return (
		<NodeViewWrapper className="grid gap-4 rounded-lg bg-neutral-50 p-3 sm:grid-cols-[minmax(0,1fr)_14rem] dark:bg-neutral-900/60">
			<NodeViewContent className="min-w-0 [&>*>:first-child]:mt-0 [&>*>:last-child]:mb-0 [&>:first-child]:mt-0 [&>:last-child]:mb-0" />
			<div contentEditable={false} className="not-prose flex flex-col gap-2">
				{src ? (
					kind === "video" ? (
						<video
							src={src}
							poster={poster ?? undefined}
							muted
							loop
							playsInline
							controls
							preload="metadata"
							className="w-full rounded-md bg-neutral-950"
						/>
					) : (
						<img src={src} alt={alt ?? ""} className="w-full rounded-md" />
					)
				) : (
					<label
						htmlFor={inputId}
						className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-neutral-300 text-center text-xs text-neutral-500 hover:border-neutral-500 dark:border-neutral-700 dark:text-neutral-400"
					>
						<span className="text-lg" aria-hidden="true">
							▣
						</span>
						Add image or video
					</label>
				)}
				{src && (
					<input
						value={alt ?? ""}
						onChange={(event) => updateAttributes({ alt: event.target.value })}
						placeholder={kind === "video" ? "Describe the video" : "Alt text (describe the image)"}
						aria-label="Media description"
						className="w-full rounded border border-neutral-200 bg-white px-2 py-1 text-xs focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-950"
					/>
				)}
				{progress !== null && (
					<p className="font-mono text-[11px] text-neutral-500">Uploading… {Math.round(progress * 100)}%</p>
				)}
				{error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
				<div className="flex flex-wrap gap-1">
					{src && (
						<>
							<label htmlFor={inputId} className={`${toolClass} cursor-pointer`}>
								Replace
							</label>
							<button
								type="button"
								onClick={() => updateAttributes({ src: null, poster: null, width: null, height: null, alt: "" })}
								className={toolClass}
							>
								Remove media
							</button>
						</>
					)}
					<button type="button" onClick={removeStep} className={`${toolClass} text-rose-600 dark:text-rose-400`}>
						Delete step
					</button>
				</div>
				<input
					id={inputId}
					type="file"
					accept={ACCEPT}
					hidden
					disabled={progress !== null}
					onChange={(event) => {
						const file = event.target.files?.[0];
						event.target.value = "";
						if (file) void upload(file);
					}}
				/>
			</div>
		</NodeViewWrapper>
	);
}
