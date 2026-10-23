import { asc, eq, inArray, sql } from "drizzle-orm";
import {
	aboutEntries,
	settings,
	type AboutEntry,
	type AboutSection,
} from "../../../database/schema";
import type { Db } from "../db.server";
import type { AboutEntryInput, AboutTextInput } from "../schemas";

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

async function nextSortOrder(db: Db, section: AboutSection): Promise<number> {
	const [{ maxOrder }] = await db
		.select({ maxOrder: sql<number>`COALESCE(MAX(${aboutEntries.sortOrder}), -1)` })
		.from(aboutEntries)
		.where(eq(aboutEntries.section, section));
	return maxOrder + 1;
}

export async function createAboutEntry(db: Db, input: AboutEntryInput): Promise<AboutEntry> {
	const [created] = await db
		.insert(aboutEntries)
		.values({ ...input, sortOrder: await nextSortOrder(db, input.section) })
		.returning();
	return created;
}

export async function updateAboutEntry(
	db: Db,
	id: number,
	input: AboutEntryInput,
): Promise<AboutEntry | null> {
	const [existing] = await db
		.select({ section: aboutEntries.section, sortOrder: aboutEntries.sortOrder })
		.from(aboutEntries)
		.where(eq(aboutEntries.id, id))
		.limit(1);
	if (!existing) return null;
	// Moving to another section appends it there instead of keeping a stale position
	const sortOrder =
		existing.section === input.section
			? existing.sortOrder
			: await nextSortOrder(db, input.section);
	const [updated] = await db
		.update(aboutEntries)
		.set({ ...input, sortOrder })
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

/**
 * Reorders entries within one section: index in `ids` becomes sortOrder.
 * Returns false (and changes nothing) unless `ids` are distinct, all exist,
 * and all belong to the same section.
 */
export async function reorderAboutEntries(db: Db, ids: number[]): Promise<boolean> {
	if (new Set(ids).size !== ids.length) return false;
	const rows = await db
		.select({ section: aboutEntries.section })
		.from(aboutEntries)
		.where(inArray(aboutEntries.id, ids));
	if (rows.length !== ids.length || new Set(rows.map((row) => row.section)).size !== 1) {
		return false;
	}
	const updates = ids.map((id, index) =>
		db.update(aboutEntries).set({ sortOrder: index }).where(eq(aboutEntries.id, id)),
	);
	await db.batch(updates as [(typeof updates)[number], ...typeof updates]);
	return true;
}

/** The long-form about text (the rest of settings comes from the layout). */
export async function getAboutText(db: Db): Promise<{ about: string; aboutJson: string | null }> {
	const [row] = await db
		.select({ about: settings.about, aboutJson: settings.aboutJson })
		.from(settings)
		.where(eq(settings.id, 1))
		.limit(1);
	return row ?? { about: "", aboutJson: null };
}

export async function updateAboutText(db: Db, input: AboutTextInput): Promise<void> {
	const values = {
		about: input.about,
		aboutJson: input.aboutJson ? JSON.stringify(input.aboutJson) : null,
	};
	// Upsert: a bare UPDATE silently matches zero rows if the single settings
	// row is ever missing.
	await db
		.insert(settings)
		.values({ id: 1, ...values })
		.onConflictDoUpdate({ target: settings.id, set: values });
}
