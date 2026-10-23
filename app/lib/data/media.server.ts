import { eq } from "drizzle-orm";
import { posts, projects, settings } from "../../../database/schema";
import type { Db } from "../db.server";

/**
 * Snapshot of every place an upload can be referenced: post and project
 * bodies (drafts included; markdown export + editor JSON), project covers,
 * the about intro (published and draft), and the avatar. Keys are 16-hex
 * content hashes, so a substring match cannot produce false positives in
 * practice.
 */
export async function listImageReferences(db: Db) {
	const [postRows, projectRows, settingsRows] = await Promise.all([
		db.select({ content: posts.content, contentJson: posts.contentJson }).from(posts),
		db
			.select({ content: projects.content, contentJson: projects.contentJson, coverKey: projects.coverKey })
			.from(projects),
		db
			.select({
				about: settings.about,
				aboutJson: settings.aboutJson,
				aboutDraftJson: settings.aboutDraftJson,
				avatarKey: settings.avatarKey,
			})
			.from(settings)
			.where(eq(settings.id, 1)),
	]);
	const corpus = [
		...postRows.flatMap((row) => [row.content, row.contentJson ?? ""]),
		...settingsRows.flatMap((row) => [row.about, row.aboutJson ?? "", row.aboutDraftJson ?? ""]),
		...projectRows.flatMap((row) => [row.content, row.contentJson ?? "", row.coverKey ?? ""]),
	].join("\n");
	const avatarKeys = new Set(settingsRows.map((row) => row.avatarKey).filter(Boolean));

	return {
		isReferenced: (key: string) => avatarKeys.has(key) || corpus.includes(key),
	};
}

export type StoredImage = { key: string; size: number; uploaded: Date };

/** Every object in the media bucket that nothing currently references. */
export async function listUnusedImages(db: Db, storage: R2Bucket): Promise<StoredImage[]> {
	const references = await listImageReferences(db);
	const unused: StoredImage[] = [];
	let cursor: string | undefined;
	do {
		const page = await storage.list({ cursor });
		for (const object of page.objects) {
			if (!references.isReferenced(object.key)) {
				unused.push({ key: object.key, size: object.size, uploaded: object.uploaded });
			}
		}
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor);
	return unused.sort((a, b) => b.uploaded.getTime() - a.uploaded.getTime());
}
