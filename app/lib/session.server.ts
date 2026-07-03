/**
 * Stateless single-admin session:
 * `session=v2.<base64url payload>.<base64url HMAC-SHA256(secret, payload)>`.
 * The payload carries the authenticated email and expiry, while one-time login
 * codes are stored separately in D1 as HMAC hashes.
 */

const COOKIE_NAME = "session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

type SessionPayload = {
	v: 2;
	email: string;
	exp: number;
};

export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

function base64urlEncode(buffer: ArrayBuffer | Uint8Array): string {
	const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
	let binary = "";
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64urlDecode(value: string): Uint8Array | null {
	try {
		const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
		const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
		const raw = atob(padded);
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

async function signHmac(secret: string, message: string): Promise<string> {
	const key = await hmacKey(secret, ["sign"]);
	const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
	return base64urlEncode(signature);
}

async function verifyHmac(
	secret: string,
	message: string,
	signatureValue: string,
): Promise<boolean> {
	const signature = base64urlDecode(signatureValue);
	if (!signature) return false;
	const key = await hmacKey(secret, ["verify"]);
	return crypto.subtle.verify(
		"HMAC",
		key,
		signature as BufferSource,
		new TextEncoder().encode(message),
	);
}

export async function hashAuthCode(
	secret: string,
	email: string,
	code: string,
): Promise<string> {
	return signHmac(secret, `auth-code:${normalizeEmail(email)}:${code}`);
}

export async function verifyAuthCode(
	secret: string,
	email: string,
	code: string,
	codeHash: string,
): Promise<boolean> {
	return verifyHmac(secret, `auth-code:${normalizeEmail(email)}:${code}`, codeHash);
}

export async function createSessionToken(secret: string, email: string): Promise<string> {
	const payload: SessionPayload = {
		v: 2,
		email: normalizeEmail(email),
		exp: Date.now() + SESSION_TTL_SECONDS * 1000,
	};
	const payloadValue = base64urlEncode(new TextEncoder().encode(JSON.stringify(payload)));
	const signature = await signHmac(secret, payloadValue);
	return `v2.${payloadValue}.${signature}`;
}

export async function verifySessionToken(
	token: string,
	secret: string,
	adminEmail: string,
): Promise<boolean> {
	const [version, payloadValue, signature] = token.split(".");
	if (version !== "v2" || !payloadValue || !signature) return false;
	if (!(await verifyHmac(secret, payloadValue, signature))) return false;

	const payloadBytes = base64urlDecode(payloadValue);
	if (!payloadBytes) return false;
	let payload: SessionPayload;
	try {
		payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as SessionPayload;
	} catch {
		return false;
	}

	return (
		payload.v === 2 &&
		typeof payload.email === "string" &&
		payload.email === normalizeEmail(adminEmail) &&
		typeof payload.exp === "number" &&
		Number.isFinite(payload.exp) &&
		payload.exp > Date.now()
	);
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
	if (!token || !env.SESSION_SECRET || !env.ADMIN_EMAIL) return false;
	return verifySessionToken(token, env.SESSION_SECRET, env.ADMIN_EMAIL);
}
