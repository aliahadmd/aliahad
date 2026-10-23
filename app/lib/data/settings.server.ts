import { eq } from "drizzle-orm";
import { settings, type SiteSettings } from "../../../database/schema";
import type { Db } from "../db.server";
import type { SettingsInput } from "../schemas";

const DEFAULT_SETTINGS: SiteSettings = {
	id: 1,
	displayName: "",
	bio: "",
	avatarKey: null,
	xUrl: null,
	youtubeUrl: null,
	githubUrl: null,
	whatsappUrl: null,
	facebookUrl: null,
	email: null,
};

/** Profile columns only: never the About text or its draft (see SiteSettings). */
const siteSettingsColumns = {
	id: settings.id,
	displayName: settings.displayName,
	bio: settings.bio,
	avatarKey: settings.avatarKey,
	xUrl: settings.xUrl,
	youtubeUrl: settings.youtubeUrl,
	githubUrl: settings.githubUrl,
	whatsappUrl: settings.whatsappUrl,
	facebookUrl: settings.facebookUrl,
	email: settings.email,
} satisfies Record<keyof SiteSettings, unknown>;

export async function getSettings(db: Db): Promise<SiteSettings> {
	const rows = await db.select(siteSettingsColumns).from(settings).where(eq(settings.id, 1)).limit(1);
	return rows[0] ?? DEFAULT_SETTINGS;
}

export async function updateSettings(db: Db, input: SettingsInput): Promise<SiteSettings> {
	const [row] = await db
		.insert(settings)
		.values({ id: 1, ...input })
		.onConflictDoUpdate({ target: settings.id, set: input })
		.returning(siteSettingsColumns);
	return row;
}
