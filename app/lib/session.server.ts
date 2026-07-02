/**
 * Stateless single-admin session: `session=<expiryMs>.<base64url HMAC-SHA256(secret, expiryMs)>`.
 * Shared by the Hono API middleware and React Router route middleware, so it
 * only depends on Web Crypto and the raw Request.
 */

const COOKIE_NAME = "session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function base64urlEncode(buffer: ArrayBuffer): string {
	let binary = "";
	for (const byte of new Uint8Array(buffer)) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64urlDecode(value: string): Uint8Array | null {
	try {
		const raw = atob(value.replaceAll("-", "+").replaceAll("_", "/"));
		const bytes = new Uint8Array(raw.length);
		for (let i = 0; i < raw.length; i++) {
			bytes[i] = raw.charCodeAt(i);
		}
		return bytes;
	} catch {
		return null;
	}
}

function hmacKey(secret: string, usages: KeyUsage[]) {
	return crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		usages,
	);
}

export async function createSessionToken(secret: string): Promise<string> {
	const expiresAt = String(Date.now() + SESSION_TTL_SECONDS * 1000);
	const key = await hmacKey(secret, ["sign"]);
	const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(expiresAt));
	return `${expiresAt}.${base64urlEncode(signature)}`;
}

export async function verifySessionToken(token: string, secret: string): Promise<boolean> {
	const dot = token.indexOf(".");
	if (dot === -1) return false;
	const expiresAt = token.slice(0, dot);
	if (!/^\d+$/.test(expiresAt)) return false;
	const signature = base64urlDecode(token.slice(dot + 1));
	if (!signature) return false;
	const key = await hmacKey(secret, ["verify"]);
	// crypto.subtle.verify is constant-time by construction
	const valid = await crypto.subtle.verify("HMAC", key, signature as BufferSource, new TextEncoder().encode(expiresAt));
	return valid && Number(expiresAt) > Date.now();
}

function cookieAttributes(requestUrl: string, maxAge: number): string {
	const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
	return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function sessionCookie(token: string, requestUrl: string): string {
	return `${COOKIE_NAME}=${token}; ${cookieAttributes(requestUrl, SESSION_TTL_SECONDS)}`;
}

export function clearSessionCookie(requestUrl: string): string {
	return `${COOKIE_NAME}=; ${cookieAttributes(requestUrl, 0)}`;
}

function getCookie(header: string | null, name: string): string | null {
	if (!header) return null;
	for (const part of header.split(";")) {
		const eq = part.indexOf("=");
		if (eq === -1) continue;
		if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
	}
	return null;
}

export async function isAuthenticated(request: Request, env: Env): Promise<boolean> {
	const token = getCookie(request.headers.get("Cookie"), COOKIE_NAME);
	// Refuse to verify against a missing secret (String(undefined) would
	// otherwise become a well-known HMAC key).
	if (!token || !env.SESSION_SECRET) return false;
	return verifySessionToken(token, env.SESSION_SECRET);
}

export async function checkPassword(candidate: string, actual: string): Promise<boolean> {
	const encoder = new TextEncoder();
	// Hash both sides to equal-length buffers, then compare in constant time.
	const [a, b] = await Promise.all([
		crypto.subtle.digest("SHA-256", encoder.encode(candidate)),
		crypto.subtle.digest("SHA-256", encoder.encode(actual)),
	]);
	const subtle = crypto.subtle as SubtleCrypto & {
		timingSafeEqual?: (x: ArrayBuffer, y: ArrayBuffer) => boolean;
	};
	if (typeof subtle.timingSafeEqual === "function") {
		return subtle.timingSafeEqual(a, b);
	}
	// Constant-time fallback for environments without the Workers extension
	const bytesA = new Uint8Array(a);
	const bytesB = new Uint8Array(b);
	let diff = 0;
	for (let i = 0; i < bytesA.length; i++) {
		diff |= bytesA[i] ^ bytesB[i];
	}
	return diff === 0;
}
