import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import {
	AUTH_CODE_MAX_ATTEMPTS,
	AUTH_CODE_SEND_COOLDOWN_MS,
	AUTH_CODE_TTL_MS,
	createAuthChallenge,
	getLatestActiveAuthChallenge,
	getRecentAuthChallenge,
	incrementAuthChallengeAttempts,
	markAuthChallengeUsed,
} from "../../app/lib/data/auth.server";
import { getDb } from "../../app/lib/db.server";
import { requestCodeSchema, verifyCodeSchema } from "../../app/lib/schemas";
import {
	clearSessionCookie,
	createSessionToken,
	hashAuthCode,
	normalizeEmail,
	sessionCookie,
	verifyAuthCode,
} from "../../app/lib/session.server";

export const authRoutes = new Hono<{ Bindings: Env }>();

function generateAuthCode(): string {
	const modulo = 1_000_000;
	const max = Math.floor(0xffffffff / modulo) * modulo;
	const values = new Uint32Array(1);
	do {
		crypto.getRandomValues(values);
	} while (values[0] >= max);
	return String(values[0] % modulo).padStart(6, "0");
}

function isAuthConfigured(env: Env): boolean {
	return Boolean(env.SESSION_SECRET && env.ADMIN_EMAIL && env.AUTH_EMAIL_FROM && env.EMAIL);
}

function logEmailError(error: unknown) {
	if (error instanceof Error) {
		const code = "code" in error ? (error as { code?: unknown }).code : undefined;
		console.error("Auth email send failed:", code, error.message);
		return;
	}
	console.error("Auth email send failed:", error);
}

async function sendAuthCodeEmail(env: Env, code: string) {
	await env.EMAIL.send({
		to: env.ADMIN_EMAIL,
		from: env.AUTH_EMAIL_FROM,
		subject: "Your aliahad.com admin code",
		text: [
			`Your aliahad.com admin login code is ${code}.`,
			"",
			"This code expires in 10 minutes. If you did not request it, you can ignore this email.",
		].join("\n"),
		html: `<p>Your aliahad.com admin login code is <strong>${code}</strong>.</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>`,
	});
}

authRoutes.post("/request-code", zValidator("json", requestCodeSchema), async (c) => {
	const { email } = c.req.valid("json");

	if (!isAuthConfigured(c.env)) {
		console.error(
			"Auth is not configured: set SESSION_SECRET, ADMIN_EMAIL, AUTH_EMAIL_FROM, and EMAIL binding",
		);
		return c.json({ ok: true });
	}

	const adminEmail = normalizeEmail(c.env.ADMIN_EMAIL);
	if (email !== adminEmail) {
		return c.json({ ok: true });
	}

	const db = getDb(c.env);
	const now = Date.now();
	const recent = await getRecentAuthChallenge(
		db,
		adminEmail,
		new Date(now - AUTH_CODE_SEND_COOLDOWN_MS),
	);
	if (recent) {
		return c.json({ ok: true });
	}

	const code = generateAuthCode();
	await createAuthChallenge(db, {
		id: crypto.randomUUID(),
		email: adminEmail,
		codeHash: await hashAuthCode(c.env.SESSION_SECRET, adminEmail, code),
		expiresAt: new Date(now + AUTH_CODE_TTL_MS),
		requestIp: c.req.header("CF-Connecting-IP") ?? null,
		userAgent: c.req.header("User-Agent") ?? null,
	});

	try {
		await sendAuthCodeEmail(c.env, code);
	} catch (error) {
		logEmailError(error);
	}

	return c.json({ ok: true });
});

authRoutes.post("/verify-code", zValidator("json", verifyCodeSchema), async (c) => {
	if (!isAuthConfigured(c.env)) {
		console.error(
			"Auth is not configured: set SESSION_SECRET, ADMIN_EMAIL, AUTH_EMAIL_FROM, and EMAIL binding",
		);
		return c.json({ error: "Auth is not configured" }, 500);
	}

	const { email, code } = c.req.valid("json");
	const adminEmail = normalizeEmail(c.env.ADMIN_EMAIL);
	if (email !== adminEmail) {
		return c.json({ error: "Invalid or expired code" }, 401);
	}

	const db = getDb(c.env);
	const challenge = await getLatestActiveAuthChallenge(db, adminEmail, new Date());
	if (!challenge || challenge.attempts >= AUTH_CODE_MAX_ATTEMPTS) {
		if (challenge) {
			await markAuthChallengeUsed(db, challenge.id);
		}
		return c.json({ error: "Invalid or expired code" }, 401);
	}

	const valid = await verifyAuthCode(c.env.SESSION_SECRET, adminEmail, code, challenge.codeHash);
	if (!valid) {
		if (challenge.attempts + 1 >= AUTH_CODE_MAX_ATTEMPTS) {
			await markAuthChallengeUsed(db, challenge.id);
		} else {
			await incrementAuthChallengeAttempts(db, challenge);
		}
		return c.json({ error: "Invalid or expired code" }, 401);
	}

	await markAuthChallengeUsed(db, challenge.id);
	const token = await createSessionToken(c.env.SESSION_SECRET, adminEmail);
	c.header("Set-Cookie", sessionCookie(token, c.req.url));
	return c.json({ ok: true });
});

authRoutes.post("/logout", (c) => {
	c.header("Set-Cookie", clearSessionCookie(c.req.url));
	return c.json({ ok: true });
});
