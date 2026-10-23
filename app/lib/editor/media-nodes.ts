import { Node } from "@tiptap/core";
import { Image } from "@tiptap/extension-image";
import { EMBED_PROVIDER_LABELS, embedWatchUrl, type EmbedProvider } from "../embeds";

/**
 * Media blocks. Schema only (attributes, HTML for copy/paste, markdown
 * export); the editor adds node views, and the public HTML is produced by
 * ~/lib/editor/render.server, which must handle every node here.
 */

/** Attribute that lives only in the document (not rendered by default HTML). */
const attr = <T>(defaultValue: T) => ({ default: defaultValue, rendered: false });

function formatDuration(seconds: unknown): string {
	if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return "";
	const total = Math.round(seconds);
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = String(total % 60).padStart(2, "0");
	return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export { formatDuration };

/**
 * Images gain intrinsic dimensions (no layout shift) and, for GIFs, a still
 * first frame shown to readers who prefer reduced motion. New attributes are
 * optional, so existing documents stay valid.
 */
export const MediaImage = Image.extend({
	addAttributes() {
		return {
			...this.parent?.(),
			width: attr<number | null>(null),
			height: attr<number | null>(null),
			still: attr<string | null>(null),
		};
	},
});

export const Video = Node.create({
	name: "video",
	group: "block",
	atom: true,
	draggable: true,

	addAttributes() {
		return {
			src: attr<string | null>(null),
			poster: attr<string | null>(null),
			width: attr<number | null>(null),
			height: attr<number | null>(null),
			duration: attr<number | null>(null),
			caption: attr(""),
		};
	},

	parseHTML() {
		return [
			{
				tag: 'figure[data-type="video"]',
				getAttrs: (element) => ({
					src: element.querySelector("video")?.getAttribute("src") ?? null,
					poster: element.querySelector("video")?.getAttribute("poster") ?? null,
					caption: element.querySelector("figcaption")?.textContent ?? "",
				}),
			},
		];
	},

	renderHTML({ node }) {
		const { src, poster, caption } = node.attrs;
		return [
			"figure",
			{ "data-type": "video" },
			["video", { src, poster: poster ?? undefined, controls: "true", preload: "metadata" }],
			["figcaption", {}, caption || ""],
		];
	},

	renderMarkdown: (node) => {
		const label = node.attrs?.caption || "Video";
		return `[▶ ${label}](${node.attrs?.src ?? ""})`;
	},
});

export const Audio = Node.create({
	name: "audio",
	group: "block",
	atom: true,
	draggable: true,

	addAttributes() {
		return {
			src: attr<string | null>(null),
			title: attr(""),
			duration: attr<number | null>(null),
		};
	},

	parseHTML() {
		return [
			{
				tag: 'figure[data-type="audio"]',
				getAttrs: (element) => ({
					src: element.querySelector("audio")?.getAttribute("src") ?? null,
					title: element.querySelector("figcaption")?.textContent ?? "",
				}),
			},
		];
	},

	renderHTML({ node }) {
		const { src, title } = node.attrs;
		return [
			"figure",
			{ "data-type": "audio" },
			["figcaption", {}, title || ""],
			["audio", { src, controls: "true", preload: "metadata" }],
		];
	},

	renderMarkdown: (node) => {
		const label = node.attrs?.title || "Audio";
		const duration = formatDuration(node.attrs?.duration);
		return `[♪ ${label}${duration ? ` (${duration})` : ""}](${node.attrs?.src ?? ""})`;
	},
});

/** Click-to-load YouTube/Vimeo video (see ~/lib/embeds for the URLs used). */
export const VideoEmbed = Node.create({
	name: "videoEmbed",
	group: "block",
	atom: true,
	draggable: true,

	addAttributes() {
		return {
			provider: attr<EmbedProvider | null>(null),
			videoId: attr<string | null>(null),
			title: attr(""),
			thumbnail: attr<string | null>(null),
		};
	},

	parseHTML() {
		return [
			{
				tag: 'figure[data-type="video-embed"]',
				getAttrs: (element) => ({
					provider: element.getAttribute("data-provider"),
					videoId: element.getAttribute("data-video-id"),
					title: element.querySelector("figcaption")?.textContent ?? "",
				}),
			},
		];
	},

	renderHTML({ node }) {
		const { provider, videoId, title } = node.attrs;
		return [
			"figure",
			{ "data-type": "video-embed", "data-provider": provider, "data-video-id": videoId },
			["figcaption", {}, title || ""],
		];
	},

	renderMarkdown: (node) => {
		const provider = node.attrs?.provider as EmbedProvider | null;
		const id = node.attrs?.videoId as string | null;
		if (!provider || !id) return "";
		const label = node.attrs?.title || `${EMBED_PROVIDER_LABELS[provider]} video`;
		return `[▶ ${label}](${embedWatchUrl({ provider, id })})`;
	},
});
