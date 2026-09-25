import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import {
	AUTH_CODE_MAX_ATTEMPTS,
	AUTH_CODE_TTL_MS,
	canSendAuthCode,
	claimAuthChallengeAttempt,
	createAuthChallenge,
	getLatestActiveAuthChallenge,
	markAuthChallengeUsed,
} from "../../app/lib/data/auth.server";
import { getDb } from "../../app/lib/db.server";
import { requestCodeSchema, verifyCodeSchema } from "../../app/lib/schemas";
import {
	clearSessionCookie,
	createSession,
	hashAuthCode,
	normalizeEmail,
	revokeSession,
	sessionCookie,
	verifyAuthCode,
} from "../../app/lib/session.server";
import { clientIp, rateLimit } from "./rate-limit";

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

async function sendAuthCodeEmail(env: Env, siteName: string, code: string) {
	const minutes = Math.round(AUTH_CODE_TTL_MS / 60_000);
	const expiry = `This code expires in ${minutes} minutes. If you did not request it, you can ignore this email.`;
	await env.EMAIL.send({
		to: env.ADMIN_EMAIL,
		from: env.AUTH_EMAIL_FROM,
		subject: `Your ${siteName} admin code`,
		text: [`Your ${siteName} admin login code is ${code}.`, "", expiry].join("\n"),
		html: `<p>Your ${siteName} admin login code is <strong>${code}</strong>.</p><p>${expiry}</p>`,
	});
}

// Per-IP throttle on both endpoints; per-address limits live in the data layer
authRoutes.use("/request-code", rateLimit("AUTH_RATE_LIMITER"));
authRoutes.use("/verify-code", rateLimit("AUTH_RATE_LIMITER"));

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
	const now = new Date();
	// Cooldown + hourly cap: silently skip so the response never reveals state
	if (!(await canSendAuthCode(db, adminEmail, now))) {
		return c.json({ ok: true });
	}

	const code = generateAuthCode();
	await createAuthChallenge(db, {
		id: crypto.randomUUID(),
		email: adminEmail,
		codeHash: await hashAuthCode(c.env.SESSION_SECRET, adminEmail, code),
		expiresAt: new Date(now.getTime() + AUTH_CODE_TTL_MS),
		requestIp: clientIp(c),
		userAgent: c.req.header("User-Agent") ?? null,
	});

	try {
		await sendAuthCodeEmail(c.env, new URL(c.req.url).hostname, code);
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
	const now = new Date();
	const challenge = await getLatestActiveAuthChallenge(db, adminEmail, now);
	// Reserve the attempt before checking the code so concurrent guesses
	// cannot exceed AUTH_CODE_MAX_ATTEMPTS
	const attempts = challenge ? await claimAuthChallengeAttempt(db, challenge.id, now) : null;
	if (!challenge || attempts === null) {
		return c.json({ error: "Invalid or expired code" }, 401);
	}

	const valid = await verifyAuthCode(c.env.SESSION_SECRET, adminEmail, code, challenge.codeHash);
	if (!valid) {
		if (attempts >= AUTH_CODE_MAX_ATTEMPTS) {
			await markAuthChallengeUsed(db, challenge.id);
		}
		return c.json({ error: "Invalid or expired code" }, 401);
	}

	// Single use: only the request that flips usedAt gets a session
	if (!(await markAuthChallengeUsed(db, challenge.id))) {
		return c.json({ error: "Invalid or expired code" }, 401);
	}
	const token = await createSession(c.env, adminEmail);
	c.header("Set-Cookie", sessionCookie(token, c.req.url));
	return c.json({ ok: true });
});

authRoutes.post("/logout", async (c) => {
	await revokeSession(c.req.raw, c.env);
	c.header("Set-Cookie", clearSessionCookie(c.req.url));
	return c.json({ ok: true });
});
