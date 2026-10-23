import { Hono } from "hono";
import { embedWatchUrl, parseEmbedUrl } from "../../app/lib/embeds";

export const embedRoutes = new Hono<{ Bindings: Env }>();

type OEmbed = { title?: unknown; thumbnail_url?: unknown };

const OEMBED_ENDPOINTS = {
	youtube: "https://www.youtube.com/oembed",
	vimeo: "https://vimeo.com/api/oembed.json",
} as const;

/** https thumbnails from the providers' own image CDNs only (they end up in img-src). */
const THUMBNAIL_HOSTS = /^(?:i\.ytimg\.com|i\.vimeocdn\.com)$/;

function safeThumbnail(value: unknown): string | null {
	if (typeof value !== "string") return null;
	try {
		const url = new URL(value);
		return url.protocol === "https:" && THUMBNAIL_HOSTS.test(url.hostname) ? url.href : null;
	} catch {
		return null;
	}
}

/**
 * GET /api/admin/embeds?url=… → { provider, id, title, thumbnail }.
 * Title and thumbnail come from the provider's oEmbed endpoint (fetched by
 * the Worker: the admin page's CSP only allows connecting to itself). If
 * oEmbed is unavailable the embed still works, just without them.
 */
embedRoutes.get("/", async (c) => {
	const ref = parseEmbedUrl(c.req.query("url") ?? "");
	if (!ref) {
		return c.json({ error: "Paste a YouTube or Vimeo link" }, 400);
	}
	let title: string | null = null;
	let thumbnail: string | null =
		ref.provider === "youtube" ? `https://i.ytimg.com/vi/${ref.id}/hqdefault.jpg` : null;
	try {
		const endpoint = new URL(OEMBED_ENDPOINTS[ref.provider]);
		endpoint.searchParams.set("url", embedWatchUrl(ref));
		endpoint.searchParams.set("format", "json");
		const res = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
		if (res.ok) {
			const data = (await res.json()) as OEmbed;
			title = typeof data.title === "string" ? data.title.slice(0, 300) : null;
			thumbnail = safeThumbnail(data.thumbnail_url) ?? thumbnail;
		}
	} catch {
		// Network/timeout: fall back to id-only
	}
	return c.json({ ...ref, title, thumbnail });
});
