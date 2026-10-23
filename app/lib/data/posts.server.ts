import { and, desc, eq, ne, sql } from "drizzle-orm";
import { postLikes, posts, type Post } from "../../../database/schema";
import type { Db } from "../db.server";
import type { PostInput } from "../schemas";

/** The columns list views need; post bodies stay out of page payloads. */
const postSummaryColumns = {
	id: posts.id,
	slug: posts.slug,
	title: posts.title,
	publishedAt: posts.publishedAt,
	createdAt: posts.createdAt,
	updatedAt: posts.updatedAt,
};

export type PostSummary = Pick<Post, keyof typeof postSummaryColumns>;

/** Newest first; pass `limit` for the most recent N. */
export async function listPublishedPostSummaries(db: Db, limit?: number): Promise<PostSummary[]> {
	const query = db
		.select(postSummaryColumns)
		.from(posts)
		.where(eq(posts.status, "published"))
		.orderBy(desc(posts.publishedAt), desc(posts.id));
	return limit === undefined ? query : query.limit(limit);
}

/** Published posts the admin chose to feature on the home page, newest first. */
export async function listFeaturedPostSummaries(db: Db): Promise<PostSummary[]> {
	return db
		.select(postSummaryColumns)
		.from(posts)
		.where(and(eq(posts.status, "published"), eq(posts.featured, true)))
		.orderBy(desc(posts.publishedAt), desc(posts.id));
}

/** Full rows (with content) for the RSS feed. */
export async function listRecentPublishedPosts(db: Db, limit: number): Promise<Post[]> {
	return db
		.select()
		.from(posts)
		.where(eq(posts.status, "published"))
		.orderBy(desc(posts.publishedAt), desc(posts.id))
		.limit(limit);
}

export async function listAllPosts(db: Db): Promise<Post[]> {
	return db.select().from(posts).orderBy(desc(posts.updatedAt), desc(posts.id));
}

export async function getPublishedPostBySlug(db: Db, slug: string): Promise<Post | null> {
	const rows = await db
		.select()
		.from(posts)
		.where(and(eq(posts.slug, slug), eq(posts.status, "published")))
		.limit(1);
	return rows[0] ?? null;
}

/** Any status: the admin's draft preview (callers check the session). */
export async function getPostBySlug(db: Db, slug: string): Promise<Post | null> {
	const rows = await db.select().from(posts).where(eq(posts.slug, slug)).limit(1);
	return rows[0] ?? null;
}

export async function getPostById(db: Db, id: number): Promise<Post | null> {
	const rows = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
	return rows[0] ?? null;
}

export async function getReadNextPosts(
	db: Db,
	excludeSlug: string,
	limit: number,
): Promise<PostSummary[]> {
	return db
		.select(postSummaryColumns)
		.from(posts)
		.where(and(eq(posts.status, "published"), ne(posts.slug, excludeSlug)))
		.orderBy(desc(posts.publishedAt), desc(posts.id))
		.limit(limit);
}

/** PostInput → column values (the document is stored as JSON text). */
function postColumns({ contentJson, ...input }: PostInput) {
	return { ...input, contentJson: contentJson ? JSON.stringify(contentJson) : null };
}

export async function createPost(db: Db, input: PostInput): Promise<Post> {
	const now = new Date();
	const [created] = await db
		.insert(posts)
		.values({
			...postColumns(input),
			publishedAt: input.status === "published" ? now : null,
			createdAt: now,
			updatedAt: now,
		})
		.returning();
	return created;
}

export async function updatePost(db: Db, id: number, input: PostInput): Promise<Post | null> {
	const existing = await getPostById(db, id);
	if (!existing) return null;
	// First publish stamps publishedAt; re-publishing keeps the original date.
	const publishedAt =
		input.status === "published" ? (existing.publishedAt ?? new Date()) : existing.publishedAt;
	const [updated] = await db
		.update(posts)
				.set({ ...postColumns(input), publishedAt, updatedAt: new Date() })
		.where(eq(posts.id, id))
		.returning();
	return updated ?? null;
}

/** Toggles home-page featuring without touching updatedAt (not a content edit). */
export async function setPostFeatured(db: Db, id: number, featured: boolean): Promise<boolean> {
	const updated = await db
		.update(posts)
		.set({ featured })
		.where(eq(posts.id, id))
		.returning({ id: posts.id });
	return updated.length > 0;
}

export async function deletePost(db: Db, id: number): Promise<boolean> {
	const deleted = await db.delete(posts).where(eq(posts.id, id)).returning({ id: posts.id });
	return deleted.length > 0;
}

/**
 * Records one like per (post, visitor). A repeat like from the same visitor
 * is a no-op that returns the current count. Returns null if the post is
 * missing or unpublished.
 */
export async function likePost(
	db: Db,
	slug: string,
	visitorHash: string,
): Promise<{ likes: number } | null> {
	const [post] = await db
		.select({ id: posts.id, likes: posts.likesCount })
		.from(posts)
		.where(and(eq(posts.slug, slug), eq(posts.status, "published")))
		.limit(1);
	if (!post) return null;

	const inserted = await db
		.insert(postLikes)
		.values({ postId: post.id, visitorHash })
		.onConflictDoNothing()
		.returning({ postId: postLikes.postId });
	if (inserted.length === 0) {
		return { likes: post.likes };
	}

	const [updated] = await db
		.update(posts)
		.set({ likesCount: sql`${posts.likesCount} + 1` })
		.where(eq(posts.id, post.id))
		.returning({ likes: posts.likesCount });
	return updated ?? null;
}
