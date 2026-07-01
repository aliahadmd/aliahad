import { and, desc, eq, ne, sql } from "drizzle-orm";
import { posts, type Post } from "../../../database/schema";
import type { Db } from "../db.server";
import type { PostInput } from "../schemas";

export async function listPublishedPosts(db: Db): Promise<Post[]> {
	return db
		.select()
		.from(posts)
		.where(eq(posts.status, "published"))
		.orderBy(desc(posts.publishedAt), desc(posts.id));
}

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

export async function getPostById(db: Db, id: number): Promise<Post | null> {
	const rows = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
	return rows[0] ?? null;
}

export async function getReadNextPosts(db: Db, excludeSlug: string, limit: number): Promise<Post[]> {
	return db
		.select()
		.from(posts)
		.where(and(eq(posts.status, "published"), ne(posts.slug, excludeSlug)))
		.orderBy(desc(posts.publishedAt), desc(posts.id))
		.limit(limit);
}

export async function createPost(db: Db, input: PostInput): Promise<Post> {
	const now = new Date();
	const [created] = await db
		.insert(posts)
		.values({
			...input,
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
		.set({ ...input, publishedAt, updatedAt: new Date() })
		.where(eq(posts.id, id))
		.returning();
	return updated ?? null;
}

export async function deletePost(db: Db, id: number): Promise<boolean> {
	const deleted = await db.delete(posts).where(eq(posts.id, id)).returning({ id: posts.id });
	return deleted.length > 0;
}

export async function likePost(db: Db, slug: string): Promise<{ likes: number } | null> {
	const [updated] = await db
		.update(posts)
		.set({ likesCount: sql`${posts.likesCount} + 1` })
		.where(and(eq(posts.slug, slug), eq(posts.status, "published")))
		.returning({ likes: posts.likesCount });
	return updated ?? null;
}
