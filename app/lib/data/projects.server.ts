import { asc, eq, inArray, sql } from "drizzle-orm";
import { projects, type Project } from "../../../database/schema";
import type { Db } from "../db.server";
import type { ProjectInput } from "../schemas";

const projectOrder = [asc(projects.kind), asc(projects.sortOrder), asc(projects.id)] as const;

export async function listPublishedProjects(db: Db): Promise<Project[]> {
	return db
		.select()
		.from(projects)
		.where(eq(projects.status, "published"))
		.orderBy(...projectOrder);
}

export async function listAllProjects(db: Db): Promise<Project[]> {
	return db.select().from(projects).orderBy(...projectOrder);
}

export async function createProject(db: Db, input: ProjectInput): Promise<Project> {
	const [{ maxOrder }] = await db
		.select({ maxOrder: sql<number>`COALESCE(MAX(${projects.sortOrder}), -1)` })
		.from(projects)
		.where(eq(projects.kind, input.kind));
	const [created] = await db
		.insert(projects)
		.values({ ...input, sortOrder: maxOrder + 1 })
		.returning();
	return created;
}

export async function updateProject(db: Db, id: number, input: ProjectInput): Promise<Project | null> {
	const [existing] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
	if (!existing) return null;

	let sortOrder = existing.sortOrder;
	if (existing.kind !== input.kind) {
		const [{ maxOrder }] = await db
			.select({ maxOrder: sql<number>`COALESCE(MAX(${projects.sortOrder}), -1)` })
			.from(projects)
			.where(eq(projects.kind, input.kind));
		sortOrder = maxOrder + 1;
	}

	const [updated] = await db
		.update(projects)
		.set({ ...input, sortOrder })
		.where(eq(projects.id, id))
		.returning();
	return updated ?? null;
}

/** Toggles home-page featuring without changing the project's position. */
export async function setProjectFeatured(db: Db, id: number, featured: boolean): Promise<boolean> {
	const updated = await db
		.update(projects)
		.set({ featured })
		.where(eq(projects.id, id))
		.returning({ id: projects.id });
	return updated.length > 0;
}

export async function deleteProject(db: Db, id: number): Promise<boolean> {
	const deleted = await db.delete(projects).where(eq(projects.id, id)).returning({ id: projects.id });
	return deleted.length > 0;
}

/**
 * Reorders projects within one kind: index in `ids` becomes sortOrder.
 * Returns false (and changes nothing) unless `ids` are distinct, all exist,
 * and all share the same kind.
 */
export async function reorderProjects(db: Db, ids: number[]): Promise<boolean> {
	if (new Set(ids).size !== ids.length) return false;
	const rows = await db
		.select({ kind: projects.kind })
		.from(projects)
		.where(inArray(projects.id, ids));
	if (rows.length !== ids.length || new Set(rows.map((row) => row.kind)).size !== 1) {
		return false;
	}
	const updates = ids.map((id, index) =>
		db.update(projects).set({ sortOrder: index }).where(eq(projects.id, id)),
	);
	await db.batch(updates as [(typeof updates)[number], ...typeof updates]);
	return true;
}
