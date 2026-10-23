import { asc, eq, inArray, sql } from "drizzle-orm";
import {
	aboutEntries,
	settings,
	type AboutEntry,
	type AboutSection,
} from "../../../database/schema";
import type { Db } from "../db.server";
import type { AboutDraftInput, AboutEntryInput, AboutTextInput } from "../schemas";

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

export type AboutText = {
	/** Markdown export of the published document */
	about: string;
	aboutJson: string | null;
	/** Unpublished edits (admin-only preview); null when there are none */
	draftJson: string | null;
	draftSavedAt: Date | null;
	publishedAt: Date | null;
};

/** The About intro, published and draft (the rest of settings comes from the layout). */
export async function getAboutText(db: Db): Promise<AboutText> {
	const [row] = await db
		.select({
			about: settings.about,
			aboutJson: settings.aboutJson,
			draftJson: settings.aboutDraftJson,
			draftSavedAt: settings.aboutDraftSavedAt,
			publishedAt: settings.aboutPublishedAt,
		})
		.from(settings)
		.where(eq(settings.id, 1))
		.limit(1);
	return row ?? { about: "", aboutJson: null, draftJson: null, draftSavedAt: null, publishedAt: null };
}

// Upserts: a bare UPDATE silently matches zero rows if the single settings
// row is ever missing.
async function writeAboutColumns(db: Db, values: Partial<typeof settings.$inferInsert>) {
	await db
		.insert(settings)
		.values({ id: 1, ...values })
		.onConflictDoUpdate({ target: settings.id, set: values });
}

/** Publishes the intro and clears any draft (it is now the live version). */
export async function publishAboutText(db: Db, input: AboutTextInput): Promise<void> {
	await writeAboutColumns(db, {
		about: input.about,
		aboutJson: JSON.stringify(input.aboutJson),
		aboutDraftJson: null,
		aboutDraftSavedAt: null,
		aboutPublishedAt: new Date(),
	});
}

/** Saves unpublished edits; the public page keeps showing the published intro. */
export async function saveAboutDraft(db: Db, input: AboutDraftInput): Promise<Date> {
	const savedAt = new Date();
	await writeAboutColumns(db, { aboutDraftJson: JSON.stringify(input.aboutJson), aboutDraftSavedAt: savedAt });
	return savedAt;
}

export async function discardAboutDraft(db: Db): Promise<void> {
	await writeAboutColumns(db, { aboutDraftJson: null, aboutDraftSavedAt: null });
}
