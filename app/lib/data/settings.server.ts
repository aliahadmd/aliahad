import { eq } from "drizzle-orm";
import { settings, type Settings } from "../../../database/schema";
import type { Db } from "../db.server";
import type { SettingsInput } from "../schemas";

const DEFAULT_SETTINGS: Settings = {
	id: 1,
	displayName: "",
	bio: "",
		about: "",
	aboutJson: null,

	avatarKey: null,
	xUrl: null,
	youtubeUrl: null,
	githubUrl: null,
	whatsappUrl: null,
	facebookUrl: null,
	email: null,
};

export async function getSettings(db: Db): Promise<Settings> {
	const rows = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
	return rows[0] ?? DEFAULT_SETTINGS;
}

export async function updateSettings(db: Db, input: SettingsInput): Promise<Settings> {
	const [row] = await db
		.insert(settings)
		.values({ id: 1, ...input })
		.onConflictDoUpdate({ target: settings.id, set: input })
		.returning();
	return row;
}
