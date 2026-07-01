import { asc, eq, sql } from "drizzle-orm";
import { projects, type Project } from "../../../database/schema";
import type { Db } from "../db.server";
import type { ProjectInput } from "../schemas";

export async function listProjects(db: Db): Promise<Project[]> {
	return db.select().from(projects).orderBy(asc(projects.sortOrder), asc(projects.id));
}

export async function createProject(db: Db, input: ProjectInput): Promise<Project> {
	const [{ maxOrder }] = await db
		.select({ maxOrder: sql<number>`COALESCE(MAX(${projects.sortOrder}), -1)` })
		.from(projects);
	const [created] = await db
		.insert(projects)
		.values({ ...input, sortOrder: maxOrder + 1 })
		.returning();
	return created;
}

export async function updateProject(db: Db, id: number, input: ProjectInput): Promise<Project | null> {
	const [updated] = await db.update(projects).set(input).where(eq(projects.id, id)).returning();
	return updated ?? null;
}

export async function deleteProject(db: Db, id: number): Promise<boolean> {
	const deleted = await db.delete(projects).where(eq(projects.id, id)).returning({ id: projects.id });
	return deleted.length > 0;
}

export async function reorderProjects(db: Db, ids: number[]): Promise<void> {
	const updates = ids.map((id, index) =>
		db.update(projects).set({ sortOrder: index }).where(eq(projects.id, id)),
	);
	if (updates.length > 0) {
		await db.batch(updates as [(typeof updates)[number], ...typeof updates]);
	}
}
