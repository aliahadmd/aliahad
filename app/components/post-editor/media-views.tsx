import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { EMBED_PROVIDER_LABELS, type EmbedProvider } from "~/lib/embeds";
import { formatDuration } from "~/lib/editor/media-nodes";

/**
 * Editor-only views for media blocks: the real media (native controls are
 * fine in the admin) plus inline fields for captions/titles. Inputs inside a
 * node view keep their own keystrokes (Tiptap stops editor handling for them).
 */

const fieldClass =
	"mt-2 w-full border-0 bg-transparent p-0 text-sm text-neutral-500 placeholder:text-neutral-300 focus:outline-none dark:text-neutral-400 dark:placeholder:text-neutral-600";

function frameClass(selected: boolean) {
	return `rounded-lg ${selected ? "outline-2 outline-offset-2 outline-sky-500" : ""}`;
}

export function VideoView({ node, updateAttributes, selected }: ReactNodeViewProps) {
	const { src, poster, width, height, caption } = node.attrs;
	return (
		<NodeViewWrapper className="my-6">
			<video
				src={src ?? undefined}
				poster={poster ?? undefined}
				controls
				preload="metadata"
				className={`w-full bg-neutral-950 ${frameClass(selected)}`}
				style={width && height ? { aspectRatio: `${width} / ${height}` } : { aspectRatio: "16 / 9" }}
			/>
			<input
				value={caption ?? ""}
				onChange={(event) => updateAttributes({ caption: event.target.value })}
				placeholder="Add a caption…"
				aria-label="Video caption"
				className={`${fieldClass} italic`}
			/>
		</NodeViewWrapper>
	);
}

export function AudioView({ node, updateAttributes, selected }: ReactNodeViewProps) {
	const { src, title, duration } = node.attrs;
	const length = formatDuration(duration);
	return (
		<NodeViewWrapper
			className={`my-6 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900 ${frameClass(selected)}`}
		>
			<div className="flex items-baseline gap-3">
				<input
					value={title ?? ""}
					onChange={(event) => updateAttributes({ title: event.target.value })}
					placeholder="Title"
					aria-label="Audio title"
					className="min-w-0 flex-1 border-0 bg-transparent p-0 font-semibold text-neutral-900 placeholder:text-neutral-300 focus:outline-none dark:text-neutral-100 dark:placeholder:text-neutral-600"
				/>
				{length && <span className="font-mono text-xs text-neutral-400">{length}</span>}
			</div>
			<audio src={src ?? undefined} controls preload="metadata" className="mt-2 w-full" />
		</NodeViewWrapper>
	);
}

export function VideoEmbedView({ node, updateAttributes, selected }: ReactNodeViewProps) {
	const { provider, title, thumbnail } = node.attrs;
	const providerLabel = EMBED_PROVIDER_LABELS[provider as EmbedProvider] ?? "Video";
	return (
		<NodeViewWrapper className="my-6">
			<div
				className={`relative aspect-video overflow-hidden bg-neutral-900 ${frameClass(selected)}`}
				contentEditable={false}
			>
				{thumbnail && <img src={thumbnail} alt="" className="absolute inset-0 m-0 h-full w-full object-cover" />}
				<span className="absolute left-3 top-3 rounded bg-black/60 px-2 py-0.5 font-mono text-[11px] text-white">
					{providerLabel} · loads on click
				</span>
				<span
					aria-hidden="true"
					className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-xl text-white"
				>
					▶
				</span>
			</div>
			<input
				value={title ?? ""}
				onChange={(event) => updateAttributes({ title: event.target.value })}
				placeholder={`${providerLabel} video title`}
				aria-label="Embed title"
				className={`${fieldClass} italic`}
			/>
		</NodeViewWrapper>
	);
}
