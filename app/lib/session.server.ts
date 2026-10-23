/**
 * Single-admin session:
 * `session=v3.<base64url payload>.<base64url HMAC-SHA256(secret, payload)>`.
 * The signed payload carries the session id, email and expiry; the id must
 * also match a live row in `admin_sessions`, so logout (or a revoked row)
 * invalidates a token server-side instead of only clearing the cookie.
 * One-time login codes are stored separately in D1 as HMAC hashes.
 */

import { and, eq, gt, isNotNull, isNull, lt, or } from "drizzle-orm";
import { adminSessions } from "../../database/schema";
import { getDb } from "./db.server";

const COOKIE_NAME = "session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

type SessionPayload = {
	v: 3;
	sid: string;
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

export async function signHmac(secret: string, message: string): Promise<string> {
	const key = await hmacKey(secret, ["sign"]);
	const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
	return base64urlEncode(signature);
}

export async function verifyHmac(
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

async function signSessionPayload(secret: string, payload: SessionPayload): Promise<string> {
	const payloadValue = base64urlEncode(new TextEncoder().encode(JSON.stringify(payload)));
	const signature = await signHmac(secret, payloadValue);
	return `v3.${payloadValue}.${signature}`;
}

/** Returns the signed payload, or null if the token is malformed, forged or expired. */
async function readSessionToken(
	token: string,
	secret: string,
	adminEmail: string,
): Promise<SessionPayload | null> {
	const [version, payloadValue, signature] = token.split(".");
	if (version !== "v3" || !payloadValue || !signature) return null;
	if (!(await verifyHmac(secret, payloadValue, signature))) return null;

	const payloadBytes = base64urlDecode(payloadValue);
	if (!payloadBytes) return null;
	let payload: SessionPayload;
	try {
		payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as SessionPayload;
	} catch {
		return null;
	}

	const valid =
		payload.v === 3 &&
		typeof payload.sid === "string" &&
		typeof payload.email === "string" &&
		payload.email === normalizeEmail(adminEmail) &&
		typeof payload.exp === "number" &&
		Number.isFinite(payload.exp) &&
		payload.exp > Date.now();
	return valid ? payload : null;
}

/** Records a new session in D1 and returns its signed cookie token. */
export async function createSession(env: Env, email: string): Promise<string> {
	const db = getDb(env);
	const now = new Date();
	const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
	const payload: SessionPayload = {
		v: 3,
		sid: crypto.randomUUID(),
		email: normalizeEmail(email),
		exp: expiresAt.getTime(),
	};
	// Sessions table cleanup rides along with each login
	await db
		.delete(adminSessions)
		.where(or(isNotNull(adminSessions.revokedAt), lt(adminSessions.expiresAt, now)));
	await db.insert(adminSessions).values({
		id: payload.sid,
		email: payload.email,
		createdAt: now,
		expiresAt,
	});
	return signSessionPayload(env.SESSION_SECRET, payload);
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

async function getSessionPayload(request: Request, env: Env): Promise<SessionPayload | null> {
	const token = getCookie(request.headers.get("Cookie"), COOKIE_NAME);
	if (!token || !env.SESSION_SECRET || !env.ADMIN_EMAIL) return null;
	return readSessionToken(token, env.SESSION_SECRET, env.ADMIN_EMAIL);
}

export async function isAuthenticated(request: Request, env: Env): Promise<boolean> {
	const payload = await getSessionPayload(request, env);
	if (!payload) return false;
	const rows = await getDb(env)
		.select({ id: adminSessions.id })
		.from(adminSessions)
		.where(
			and(
				eq(adminSessions.id, payload.sid),
				isNull(adminSessions.revokedAt),
				gt(adminSessions.expiresAt, new Date()),
			),
		)
		.limit(1);
	return rows.length > 0;
}

/** Revokes the session carried by the request's cookie, if any. */
export async function revokeSession(request: Request, env: Env): Promise<void> {
	const payload = await getSessionPayload(request, env);
	if (!payload) return;
	await getDb(env)
		.update(adminSessions)
		.set({ revokedAt: new Date() })
		.where(eq(adminSessions.id, payload.sid));
}
