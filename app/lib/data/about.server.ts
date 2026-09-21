import { asc, eq, sql } from "drizzle-orm";
import {
	aboutEntries,
	settings,
	type AboutEntry,
	type AboutSection,
} from "../../../database/schema";
import type { Db } from "../db.server";
import type { AboutEntryInput } from "../schemas";

export async function listAboutEntries(db: Db): Promise<AboutEntry[]> {
	return db
		.select()
		.from(aboutEntries)
		.orderBy(asc(aboutEntries.sortOrder), asc(aboutEntries.id));
}

export function groupAboutEntries(
	entries: AboutEntry[],
): Record<AboutSection, AboutEntry[]> {
	const groups: Record<AboutSection, AboutEntry[]> = {
		work: [],
		education: [],
		skills: [],
		awards: [],
		languages: [],
	};
	for (const entry of entries) {
		groups[entry.section].push(entry);
	}
	return groups;
}

export async function createAboutEntry(db: Db, input: AboutEntryInput): Promise<AboutEntry> {
	const [{ maxOrder }] = await db
		.select({ maxOrder: sql<number>`COALESCE(MAX(${aboutEntries.sortOrder}), -1)` })
		.from(aboutEntries)
		.where(eq(aboutEntries.section, input.section));
	const [created] = await db
		.insert(aboutEntries)
		.values({ ...input, sortOrder: maxOrder + 1 })
		.returning();
	return created;
}

export async function updateAboutEntry(
	db: Db,
	id: number,
	input: AboutEntryInput,
): Promise<AboutEntry | null> {
	const [updated] = await db
		.update(aboutEntries)
		.set(input)
		.where(eq(aboutEntries.id, id))
		.returning();
	return updated ?? null;
}

export async function deleteAboutEntry(db: Db, id: number): Promise<boolean> {
	const deleted = await db
		.delete(aboutEntries)
		.where(eq(aboutEntries.id, id))
		.returning({ id: aboutEntries.id });
	return deleted.length > 0;
}

/** Reorders entries within one section: index in `ids` becomes sortOrder. */
export async function reorderAboutEntries(db: Db, ids: number[]): Promise<void> {
	const updates = ids.map((id, index) =>
		db.update(aboutEntries).set({ sortOrder: index }).where(eq(aboutEntries.id, id)),
	);
	if (updates.length > 0) {
		await db.batch(updates as [(typeof updates)[number], ...typeof updates]);
	}
}

export async function updateAboutText(db: Db, about: string): Promise<void> {
	// Upsert: a bare UPDATE silently matches zero rows if the single settings
	// row is ever missing.
	await db
		.insert(settings)
		.values({ id: 1, about })
		.onConflictDoUpdate({ target: settings.id, set: { about } });
}
