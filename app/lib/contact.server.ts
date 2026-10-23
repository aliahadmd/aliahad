import { signHmac, verifyHmac } from "./session.server";

/**
 * The contact form carries a signed timestamp issued when the page renders.
 * Bots that post straight to the API (no token) or submit within a few
 * seconds of loading the page are dropped; a stale token (a day old) asks
 * the visitor to reload. No cookies, no third-party CAPTCHA.
 */
const MIN_FILL_MS = 3_000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type ContactTokenCheck = "ok" | "invalid" | "too-fast" | "expired";

export async function issueContactToken(secret: string, now = Date.now()): Promise<string> {
	return `${now}.${await signHmac(secret, `contact:${now}`)}`;
}

export async function checkContactToken(
	secret: string,
	token: string,
	now = Date.now(),
): Promise<ContactTokenCheck> {
	const [issuedValue, signature] = token.split(".");
	const issued = Number(issuedValue);
	if (!Number.isSafeInteger(issued) || !signature) return "invalid";
	if (!(await verifyHmac(secret, `contact:${issued}`, signature))) return "invalid";
	const age = now - issued;
	if (age < MIN_FILL_MS) return "too-fast";
	if (age > MAX_AGE_MS) return "expired";
	return "ok";
}
