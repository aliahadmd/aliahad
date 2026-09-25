import { and, count, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { authChallenges, type AuthChallenge } from "../../../database/schema";
import type { Db } from "../db.server";

export const AUTH_CODE_TTL_MS = 10 * 60 * 1000;
export const AUTH_CODE_SEND_COOLDOWN_MS = 60 * 1000;
export const AUTH_CODE_MAX_ATTEMPTS = 5;
/** Caps how many codes one address can be sent per rolling hour. */
export const AUTH_CODE_HOURLY_LIMIT = 5;
const HOUR_MS = 60 * 60 * 1000;
/** Challenges are kept this long so the hourly limit can count them. */
const AUTH_CHALLENGE_RETENTION_MS = 24 * HOUR_MS;

type CreateAuthChallengeInput = {
	id: string;
	email: string;
	codeHash: string;
	expiresAt: Date;
	requestIp: string | null;
	userAgent: string | null;
};

/**
 * Whether a new code may be sent now: none in the cooldown window and fewer
 * than AUTH_CODE_HOURLY_LIMIT in the last hour.
 */
export async function canSendAuthCode(db: Db, email: string, now: Date): Promise<boolean> {
	const [recent] = await db
		.select({ createdAt: authChallenges.createdAt })
		.from(authChallenges)
		.where(eq(authChallenges.email, email))
		.orderBy(desc(authChallenges.createdAt))
		.limit(1);
	if (recent && recent.createdAt.getTime() > now.getTime() - AUTH_CODE_SEND_COOLDOWN_MS) {
		return false;
	}
	const [{ sent }] = await db
		.select({ sent: count() })
		.from(authChallenges)
		.where(
			and(
				eq(authChallenges.email, email),
				gt(authChallenges.createdAt, new Date(now.getTime() - HOUR_MS)),
			),
		);
	return sent < AUTH_CODE_HOURLY_LIMIT;
}

export async function createAuthChallenge(
	db: Db,
	input: CreateAuthChallengeInput,
): Promise<AuthChallenge> {
	const now = new Date();
	// The table's only cleanup path. Rows are retained for a day (not deleted
	// once used) so canSendAuthCode can count recent sends.
	await db
		.delete(authChallenges)
		.where(lt(authChallenges.createdAt, new Date(now.getTime() - AUTH_CHALLENGE_RETENTION_MS)));
	// A new code supersedes any outstanding one
	await db
		.update(authChallenges)
		.set({ usedAt: now })
		.where(and(eq(authChallenges.email, input.email), isNull(authChallenges.usedAt)));
	const [created] = await db
		.insert(authChallenges)
		.values({
			...input,
			attempts: 0,
			usedAt: null,
			createdAt: now,
		})
		.returning();
	return created;
}

export async function getLatestActiveAuthChallenge(
	db: Db,
	email: string,
	now: Date,
): Promise<AuthChallenge | null> {
	const rows = await db
		.select()
		.from(authChallenges)
		.where(
			and(
				eq(authChallenges.email, email),
				isNull(authChallenges.usedAt),
				gt(authChallenges.expiresAt, now),
			),
		)
		.orderBy(desc(authChallenges.createdAt))
		.limit(1);
	return rows[0] ?? null;
}

/**
 * Atomically reserves one verification attempt. Returns the new attempt
 * count, or null when the challenge is used, expired or out of attempts.
 * Doing the check and the increment in one UPDATE is what stops parallel
 * requests from all reading the same count and exceeding the limit.
 */
export async function claimAuthChallengeAttempt(
	db: Db,
	id: string,
	now: Date,
): Promise<number | null> {
	const [claimed] = await db
		.update(authChallenges)
		.set({ attempts: sql`${authChallenges.attempts} + 1` })
		.where(
			and(
				eq(authChallenges.id, id),
				isNull(authChallenges.usedAt),
				gt(authChallenges.expiresAt, now),
				lt(authChallenges.attempts, AUTH_CODE_MAX_ATTEMPTS),
			),
		)
		.returning({ attempts: authChallenges.attempts });
	return claimed?.attempts ?? null;
}

/** Marks a challenge used; returns false if another request already did. */
export async function markAuthChallengeUsed(db: Db, id: string): Promise<boolean> {
	const updated = await db
		.update(authChallenges)
		.set({ usedAt: new Date() })
		.where(and(eq(authChallenges.id, id), isNull(authChallenges.usedAt)))
		.returning({ id: authChallenges.id });
	return updated.length > 0;
}
