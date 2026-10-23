/**
 * Video embeds (YouTube, Vimeo): URL parsing shared by the editor (paste
 * detection) and the Worker (resolver + rendering). Only these two hosts
 * are ever framed, and the CSP's frame-src is pinned to exactly them.
 */

export type EmbedProvider = "youtube" | "vimeo";

export type EmbedRef = { provider: EmbedProvider; id: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{4,12}$/;

/** Recognises youtube.com/watch?v=, youtu.be/, /shorts/, /embed/, /live/ and vimeo.com/<id> links. */
export function parseEmbedUrl(input: string): EmbedRef | null {
	let url: URL;
	try {
		url = new URL(input.trim());
	} catch {
		return null;
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") return null;
	const host = url.hostname.replace(/^(www\.|m\.)/, "");
	const segments = url.pathname.split("/").filter(Boolean);

	if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
		const candidate =
			url.searchParams.get("v") ??
			(["shorts", "embed", "live", "v"].includes(segments[0] ?? "") ? segments[1] : undefined);
		return candidate && YOUTUBE_ID.test(candidate) ? { provider: "youtube", id: candidate } : null;
	}
	if (host === "youtu.be") {
		const candidate = segments[0];
		return candidate && YOUTUBE_ID.test(candidate) ? { provider: "youtube", id: candidate } : null;
	}
	if (host === "vimeo.com" || host === "player.vimeo.com") {
		const candidate = segments.find((segment) => VIMEO_ID.test(segment));
		return candidate ? { provider: "vimeo", id: candidate } : null;
	}
	return null;
}

/** The privacy-friendly player URL loaded when the reader clicks play. */
export function embedPlayerUrl({ provider, id }: EmbedRef): string {
	return provider === "youtube"
		? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`
		: `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1`;
}

/** Canonical watch page (the no-JS / RSS fallback link). */
export function embedWatchUrl({ provider, id }: EmbedRef): string {
	return provider === "youtube" ? `https://www.youtube.com/watch?v=${id}` : `https://vimeo.com/${id}`;
}

export const EMBED_PROVIDER_LABELS: Record<EmbedProvider, string> = {
	youtube: "YouTube",
	vimeo: "Vimeo",
};
