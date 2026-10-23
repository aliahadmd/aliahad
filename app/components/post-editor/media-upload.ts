import { Extension, type Editor, type JSONContent } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { apiRequest } from "~/lib/api-client";
import { parseEmbedUrl, type EmbedProvider } from "~/lib/embeds";
import {
	formatBytes,
	MAX_MEDIA_BYTES,
	MEDIA_PART_BYTES,
	mediaKindOf,
	type MediaKind,
} from "~/lib/media";

/** Footer status: the file in flight, its progress, and the last error. */
export type UploadState = {
	pending: number;
	label: string | null;
		/** 0–1 for the current file, null when unknown */
	progress: number | null;
	error: string | null;
	/** Replaces "Uploading <label>" for non-upload work (e.g. resolving an embed) */
	message?: string;
};

export const IDLE_UPLOAD: UploadState = { pending: 0, label: null, progress: null, error: null };

type Report = (state: UploadState) => void;

// ---------- Transport ----------

/** Single-request image upload (≤ 10 MB) → public URL. */
async function uploadImageFile(file: Blob, filename: string): Promise<string> {
	const formData = new FormData();
	formData.append("image", file, filename);
	const result = await apiRequest<{ url: string }>("/api/admin/images", { method: "POST", body: formData });
	if (!result.ok) throw new Error(result.error);
	return result.data.url;
}

/** PUT one part with upload progress (fetch can't report upload progress). */
function putPart(url: string, body: Blob, onProgress: (loaded: number) => void) {
	return new Promise<{ partNumber: number; etag: string }>((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open("PUT", url);
		xhr.responseType = "json";
		xhr.upload.onprogress = (event) => onProgress(event.loaded);
		xhr.onload = () => {
			if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response);
			else reject(new Error((xhr.response as { error?: string } | null)?.error ?? `Upload failed (${xhr.status})`));
		};
		xhr.onerror = () => reject(new Error("Network error during upload"));
		xhr.send(body);
	});
}

/**
 * Audio/video go up as an R2 multipart upload in MEDIA_PART_BYTES parts
 * (Workers cap a request body at ~100 MB). The server verifies type and size
 * on completion and aborts/deletes anything that doesn't check out.
 */
async function uploadLargeMedia(file: File, onProgress: (fraction: number) => void): Promise<string> {
	const start = await apiRequest<{ key: string; uploadId: string }>("/api/admin/media/uploads", {
		method: "POST",
		json: { type: file.type, size: file.size },
	});
	if (!start.ok) throw new Error(start.error);
	const { key, uploadId } = start.data;
	const base = `/api/admin/media/uploads/${encodeURIComponent(uploadId)}`;
	try {
		const parts: { partNumber: number; etag: string }[] = [];
		for (let offset = 0, partNumber = 1; offset < file.size; offset += MEDIA_PART_BYTES, partNumber++) {
			const chunk = file.slice(offset, offset + MEDIA_PART_BYTES);
			const part = await putPart(
				`${base}/parts/${partNumber}?key=${encodeURIComponent(key)}`,
				chunk,
				(loaded) => onProgress(Math.min(1, (offset + loaded) / file.size)),
			);
			parts.push({ partNumber: part.partNumber, etag: part.etag });
		}
		const done = await apiRequest<{ url: string }>(`${base}/complete`, {
			method: "POST",
			json: { key, parts },
		});
		if (!done.ok) throw new Error(done.error);
		return done.data.url;
	} catch (error) {
		// Don't leave orphaned parts behind
		void apiRequest(`${base}?key=${encodeURIComponent(key)}`, { method: "DELETE" });
		throw error;
	}
}

// ---------- Metadata captured in the browser ----------

function canvasToWebp(canvas: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) =>
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't encode frame"))), "image/webp", 0.82),
	);
}

/** Natural size, plus (for GIFs) a still of the first frame for reduced-motion readers. */
async function imageMetadata(file: File) {
	const bitmap = await createImageBitmap(file);
	const meta: { width: number; height: number; still: string | null } = {
		width: bitmap.width,
		height: bitmap.height,
		still: null,
	};
	if (file.type === "image/gif") {
		const canvas = document.createElement("canvas");
		canvas.width = bitmap.width;
		canvas.height = bitmap.height;
		canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
		meta.still = await uploadImageFile(await canvasToWebp(canvas), "still.webp");
	}
	bitmap.close();
	return meta;
}

function loadMediaElement<T extends HTMLMediaElement>(element: T, file: File): Promise<T> {
	return new Promise((resolve, reject) => {
		element.preload = "metadata";
		element.muted = true;
		element.onloadedmetadata = () => resolve(element);
		element.onerror = () => reject(new Error("The browser can't read this file"));
		element.src = URL.createObjectURL(file);
	});
}

/** Duration, size, and a poster frame (≈10% in, max 1 s) uploaded as WebP. */
async function videoMetadata(file: File) {
	const video = await loadMediaElement(document.createElement("video"), file);
	try {
		const meta = {
			width: video.videoWidth || null,
			height: video.videoHeight || null,
			duration: Number.isFinite(video.duration) ? video.duration : null,
			poster: null as string | null,
		};
		if (video.videoWidth && video.videoHeight) {
			await new Promise<void>((resolve) => {
				video.onseeked = () => resolve();
				video.currentTime = Math.min(1, (video.duration || 0) / 10);
			});
			const canvas = document.createElement("canvas");
			canvas.width = video.videoWidth;
			canvas.height = video.videoHeight;
			canvas.getContext("2d")?.drawImage(video, 0, 0);
			meta.poster = await uploadImageFile(await canvasToWebp(canvas), "poster.webp");
		}
		return meta;
	} finally {
		URL.revokeObjectURL(video.src);
	}
}

async function audioDuration(file: File): Promise<number | null> {
	const audio = await loadMediaElement(document.createElement("audio"), file).catch(() => null);
	if (!audio) return null;
	URL.revokeObjectURL(audio.src);
	return Number.isFinite(audio.duration) ? audio.duration : null;
}

const baseName = (file: File) => file.name.replace(/\.[^.]+$/, "");

// ---------- Inserting ----------

const KIND_LABELS: Record<MediaKind, string> = { image: "Image", video: "Video", audio: "Audio" };

/** One file → uploaded → the node to insert. */
async function buildMediaNode(file: File, onProgress: (fraction: number) => void): Promise<JSONContent> {
	const kind = mediaKindOf(file.type);
	if (!kind) throw new Error(`${file.name}: unsupported file type`);
	if (file.size > MAX_MEDIA_BYTES[kind]) {
		throw new Error(`${file.name}: ${KIND_LABELS[kind]} must be ${formatBytes(MAX_MEDIA_BYTES[kind])} or smaller`);
	}
	if (kind === "image") {
		const [src, meta] = await Promise.all([
			uploadImageFile(file, file.name),
			// Metadata is a nicety: an undecodable image still uploads
			imageMetadata(file).catch(() => ({ width: null, height: null, still: null })),
		]);
		onProgress(1);
		return { type: "image", attrs: { src, alt: baseName(file), ...meta } };
	}
	if (kind === "video") {
		// e.g. HEVC .mov in Chrome: no poster/size, but the upload still works
		const meta = await videoMetadata(file).catch(() => ({
			width: null,
			height: null,
			duration: null,
			poster: null,
		}));
		const src = await uploadLargeMedia(file, onProgress);
		return { type: "video", attrs: { src, caption: "", ...meta } };
	}
	const duration = await audioDuration(file);
	const src = await uploadLargeMedia(file, onProgress);
	return { type: "audio", attrs: { src, title: baseName(file), duration } };
}

/** One image or video for a showcase step → the step's media attributes. */
export async function uploadShowcaseMedia(
	file: File,
	onProgress: (fraction: number) => void,
): Promise<Record<string, unknown>> {
	const kind = mediaKindOf(file.type);
	if (kind !== "image" && kind !== "video") {
		throw new Error(`${file.name}: a showcase step takes an image or a video`);
	}
	const { attrs = {} } = await buildMediaNode(file, onProgress);
	return {
		kind,
		src: attrs.src,
		alt: kind === "image" ? attrs.alt : baseName(file),
		poster: attrs.poster ?? null,
		width: attrs.width ?? null,
		height: attrs.height ?? null,
	};
}

/**
 * Uploads files and inserts them at `pos` (or the selection), in order.
 * Shared by paste, drop and the "/" picker commands.
 */
export async function insertUploadedMedia(editor: Editor, files: File[], report: Report, pos?: number) {
	let pending = files.length;
	let insertAt = pos;
	let lastError: string | null = null;
	for (const file of files) {
		report({ pending, label: file.name, progress: 0, error: null });
		try {
			const node = await buildMediaNode(file, (progress) =>
				report({ pending, label: file.name, progress, error: null }),
			);
			const chain = editor.chain().focus();
			if (insertAt === undefined) {
				chain.insertContent(node).run();
			} else {
				chain.insertContentAt(insertAt, node).run();
				insertAt += 1;
			}
		} catch (error) {
			lastError = error instanceof Error ? error.message : `Couldn't upload ${file.name}`;
		}
		pending -= 1;
	}
	report({ ...IDLE_UPLOAD, error: lastError });
}

/** Resolves a YouTube/Vimeo URL (title + thumbnail via the Worker) and inserts the embed. */
export async function insertVideoEmbed(editor: Editor, url: string, report: Report, pos?: number) {
		report({ pending: 1, label: null, progress: null, error: null, message: "Fetching video details…" });
	const result = await apiRequest<{ provider: EmbedProvider; id: string; title: string | null; thumbnail: string | null }>(
		`/api/admin/embeds?url=${encodeURIComponent(url)}`,
	);
	if (!result.ok) {
		report({ ...IDLE_UPLOAD, error: result.error });
		return;
	}
	const { provider, id, title, thumbnail } = result.data;
	const node = { type: "videoEmbed", attrs: { provider, videoId: id, title: title ?? "", thumbnail } };
	const chain = editor.chain().focus();
	(pos === undefined ? chain.insertContent(node) : chain.insertContentAt(pos, node)).run();
	report(IDLE_UPLOAD);
}

function mediaFiles(list: FileList | null | undefined): File[] {
	return [...(list ?? [])].filter((file) => mediaKindOf(file.type) !== null);
}

type MediaPasteOptions = { onStateChange: Report };

/**
 * Paste or drop image/audio/video files to upload them; paste a lone
 * YouTube/Vimeo link to embed it. (Tiptap's FileHandler is a paid Pro
 * extension, so this is a small plugin of our own.)
 */
export const MediaPaste = Extension.create<MediaPasteOptions>({
	name: "mediaPaste",

	addOptions() {
		return { onStateChange: () => {} };
	},

	addProseMirrorPlugins() {
		const editor = this.editor;
		const report = this.options.onStateChange;
		return [
			new Plugin({
				key: new PluginKey("mediaPaste"),
				props: {
					handlePaste(view, event) {
						const files = mediaFiles(event.clipboardData?.files);
						if (files.length > 0) {
							void insertUploadedMedia(editor, files, report);
							return true;
						}
						// A bare video link pasted on an empty line becomes an embed
						const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
						const { $from, empty } = view.state.selection;
						const onEmptyLine = empty && $from.parent.type.name === "paragraph" && $from.parent.content.size === 0;
						if (onEmptyLine && !/\s/.test(text) && parseEmbedUrl(text)) {
							void insertVideoEmbed(editor, text, report);
							return true;
						}
						return false;
					},
					handleDrop(view, event) {
						const files = mediaFiles(event.dataTransfer?.files);
						if (files.length === 0) return false;
						const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
						void insertUploadedMedia(editor, files, report, pos);
						return true;
					},
				},
			}),
		];
	},
});
