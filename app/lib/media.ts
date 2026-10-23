/**
 * Upload rules shared by the browser (pre-checks, picking the upload path)
 * and the Worker (enforcement). The server never trusts the declared type:
 * it sniffs the stored bytes and checks they belong to the declared kind.
 */

export type MediaKind = "image" | "video" | "audio";

/** Container families recognised from magic bytes. */
export type Container =
	| "jpeg"
	| "png"
	| "gif"
	| "webp"
	| "avif"
	| "mp4"
	| "webm"
	| "mp3"
	| "ogg"
	| "wav"
	| "flac";

type TypeRule = { kind: MediaKind; ext: string; containers: Container[] };

/** Accepted MIME types → kind, stored extension, and the containers that may back them. */
export const MEDIA_TYPES: Record<string, TypeRule> = {
	"image/jpeg": { kind: "image", ext: "jpg", containers: ["jpeg"] },
	"image/png": { kind: "image", ext: "png", containers: ["png"] },
	"image/webp": { kind: "image", ext: "webp", containers: ["webp"] },
	"image/gif": { kind: "image", ext: "gif", containers: ["gif"] },
	"image/avif": { kind: "image", ext: "avif", containers: ["avif"] },
	"video/mp4": { kind: "video", ext: "mp4", containers: ["mp4"] },
	"video/quicktime": { kind: "video", ext: "mov", containers: ["mp4"] },
	"video/webm": { kind: "video", ext: "webm", containers: ["webm"] },
	"audio/mpeg": { kind: "audio", ext: "mp3", containers: ["mp3"] },
	"audio/mp4": { kind: "audio", ext: "m4a", containers: ["mp4"] },
	"audio/x-m4a": { kind: "audio", ext: "m4a", containers: ["mp4"] },
	"audio/aac": { kind: "audio", ext: "m4a", containers: ["mp4"] },
	"audio/ogg": { kind: "audio", ext: "ogg", containers: ["ogg"] },
	"audio/wav": { kind: "audio", ext: "wav", containers: ["wav"] },
	"audio/x-wav": { kind: "audio", ext: "wav", containers: ["wav"] },
	"audio/webm": { kind: "audio", ext: "webm", containers: ["webm"] },
	"audio/flac": { kind: "audio", ext: "flac", containers: ["flac"] },
};

const MB = 1024 * 1024;

export const MAX_MEDIA_BYTES: Record<MediaKind, number> = {
	image: 10 * MB,
	audio: 50 * MB,
	video: 500 * MB,
};

/**
 * Multipart part size for audio/video. Workers cap request bodies at
 * ~100 MB, so big files go up in parts (R2 needs ≥ 5 MB for all but the last).
 */
export const MEDIA_PART_BYTES = 10 * MB;

/** Content-type for the `accept` attribute of each picker. */
export function acceptFor(kind: MediaKind): string {
	return Object.entries(MEDIA_TYPES)
		.filter(([, rule]) => rule.kind === kind)
		.map(([type]) => type)
		.join(",");
}

export function mediaKindOf(type: string): MediaKind | null {
	return MEDIA_TYPES[type]?.kind ?? null;
}

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
	return `${(bytes / MB).toFixed(1)} MB`;
}

/** Container family from the first bytes of a file (≥ 16 bytes recommended). */
export function sniffContainer(bytes: Uint8Array): Container | null {
	const ascii = (start: number, end: number) =>
		String.fromCharCode(...bytes.subarray(start, Math.min(end, bytes.length)));
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
	if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
	if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "gif";
	if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
	if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return "wav";
	if (ascii(4, 8) === "ftyp") {
		// AVIF is an ISO-BMFF ("ftyp") file too; tell it apart by brand
		return /^avi[fs]$/.test(ascii(8, 12)) ? "avif" : "mp4";
	}
	if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "webm";
	if (ascii(0, 3) === "ID3") return "mp3";
	// Bare MPEG audio frame sync (MP3 without an ID3 tag)
	if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return "mp3";
	if (ascii(0, 4) === "OggS") return "ogg";
	if (ascii(0, 4) === "fLaC") return "flac";
	return null;
}

/** Whether stored bytes plausibly match the declared MIME type. */
export function bytesMatchType(bytes: Uint8Array, type: string): boolean {
	const container = sniffContainer(bytes);
	const rule = MEDIA_TYPES[type];
	return Boolean(container && rule?.containers.includes(container));
}

/** Keys the upload routes create: 16-hex content hash (images) or UUID (audio/video). */
export const MEDIA_KEY_PATTERN =
	/^(?:[0-9a-f]{16}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(?:jpg|png|webp|gif|avif|mp4|mov|webm|mp3|m4a|ogg|wav|flac)$/;
