import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { projects, type Project, type ProjectSummary } from "../../../database/schema";
import type { Db } from "../db.server";
import type { ProjectInput } from "../schemas";

const projectOrder = [asc(projects.sortOrder), asc(projects.id)] as const;

/**
 * What lists need (rows, menus, the public layout loaded on every page):
 * no bodies, links or tags.
 */
const projectSummaryColumns = {
	id: projects.id,
	slug: projects.slug,
	name: projects.name,
	tagline: projects.tagline,
	url: projects.url,
	action: projects.action,
	status: projects.status,
	sortOrder: projects.sortOrder,
	featured: projects.featured,
	coverKey: projects.coverKey,
	details: projects.details,
	updatedAt: projects.updatedAt,
} satisfies Record<keyof ProjectSummary, unknown>;

export async function listPublishedProjects(db: Db): Promise<ProjectSummary[]> {
	return db
		.select(projectSummaryColumns)
		.from(projects)
		.where(eq(projects.status, "published"))
		.orderBy(...projectOrder);
}

export async function listAllProjects(db: Db): Promise<ProjectSummary[]> {
	return db.select(projectSummaryColumns).from(projects).orderBy(...projectOrder);
}

export async function getProjectById(db: Db, id: number): Promise<Project | null> {
	const [row] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
	return row ?? null;
}

/** Any status: the admin's draft preview (callers check the session). */
export async function getProjectBySlug(db: Db, slug: string): Promise<Project | null> {
	const [row] = await db
		.select()
		.from(projects)
		.where(eq(projects.slug, slug))
		.limit(1);
	return row ?? null;
}

export async function getPublishedProject(db: Db, slug: string): Promise<Project | null> {
	const [row] = await db
		.select()
		.from(projects)
		.where(and(eq(projects.slug, slug), eq(projects.status, "published")))
		.limit(1);
	return row ?? null;
}

/** Form/API shape → columns. */
function projectColumns({ contentJson, ...input }: ProjectInput) {
	return { ...input, contentJson: JSON.stringify(contentJson), updatedAt: new Date() };
}

async function nextSortOrder(db: Db): Promise<number> {
	const [{ maxOrder }] = await db
		.select({ maxOrder: sql<number>`COALESCE(MAX(${projects.sortOrder}), -1)` })
		.from(projects);
	return maxOrder + 1;
}

export async function createProject(db: Db, input: ProjectInput): Promise<Project> {
	const [created] = await db
		.insert(projects)
		.values({ ...projectColumns(input), sortOrder: await nextSortOrder(db) })
		.returning();
	return created;
}

export async function updateProject(db: Db, id: number, input: ProjectInput): Promise<Project | null> {
	const existing = await getProjectById(db, id);
	if (!existing) return null;
	const [updated] = await db
		.update(projects)
		.set(projectColumns(input))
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
 * Reorders projects: index in `ids` becomes sortOrder.
 * Returns false (and changes nothing) unless `ids` are distinct and all exist.
 */
export async function reorderProjects(db: Db, ids: number[]): Promise<boolean> {
	if (new Set(ids).size !== ids.length) return false;
	const rows = await db
		.select({ id: projects.id })
		.from(projects)
		.where(inArray(projects.id, ids));
	if (rows.length !== ids.length) {
		return false;
	}
	const updates = ids.map((id, index) =>
		db.update(projects).set({ sortOrder: index }).where(eq(projects.id, id)),
	);
	await db.batch(updates as [(typeof updates)[number], ...typeof updates]);
	return true;
}
