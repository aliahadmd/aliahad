import { and, desc, eq, gt, isNotNull, isNull, lt, or } from "drizzle-orm";
import { authChallenges, type AuthChallenge } from "../../../database/schema";
import type { Db } from "../db.server";

export const AUTH_CODE_TTL_MS = 10 * 60 * 1000;
export const AUTH_CODE_SEND_COOLDOWN_MS = 60 * 1000;
export const AUTH_CODE_MAX_ATTEMPTS = 5;

type CreateAuthChallengeInput = {
	id: string;
	email: string;
	codeHash: string;
	expiresAt: Date;
	requestIp: string | null;
	userAgent: string | null;
};

export async function getRecentAuthChallenge(
	db: Db,
	email: string,
	since: Date,
): Promise<AuthChallenge | null> {
	const rows = await db
		.select()
		.from(authChallenges)
		.where(and(eq(authChallenges.email, email), gt(authChallenges.createdAt, since)))
		.orderBy(desc(authChallenges.createdAt))
		.limit(1);
	return rows[0] ?? null;
}

export async function createAuthChallenge(
	db: Db,
	input: CreateAuthChallengeInput,
): Promise<AuthChallenge> {
	const now = new Date();
	// This delete is the table's only cleanup path: without it, used and
	// expired challenges accumulate forever.
	await db
		.delete(authChallenges)
		.where(
			and(
				eq(authChallenges.email, input.email),
				or(isNotNull(authChallenges.usedAt), lt(authChallenges.expiresAt, now)),
			),
		);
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

export async function incrementAuthChallengeAttempts(
	db: Db,
	challenge: AuthChallenge,
): Promise<void> {
	await db
		.update(authChallenges)
		.set({ attempts: challenge.attempts + 1 })
		.where(eq(authChallenges.id, challenge.id));
}

export async function markAuthChallengeUsed(db: Db, id: string): Promise<void> {
	await db.update(authChallenges).set({ usedAt: new Date() }).where(eq(authChallenges.id, id));
}
