import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { projects, type Project, type ProjectKind, type ProjectSummary } from "../../../database/schema";
import type { Db } from "../db.server";
import { PRICED_MODELS, type ProjectDetails } from "../project-details";
import type { ProjectInput } from "../schemas";

const projectOrder = [asc(projects.kind), asc(projects.sortOrder), asc(projects.id)] as const;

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
	kind: projects.kind,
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
export async function getProjectBySlug(db: Db, kind: ProjectKind, slug: string): Promise<Project | null> {
	const [row] = await db
		.select()
		.from(projects)
		.where(and(eq(projects.kind, kind), eq(projects.slug, slug)))
		.limit(1);
	return row ?? null;
}

export async function getPublishedProject(db: Db, kind: ProjectKind, slug: string): Promise<Project | null> {
	const [row] = await db
		.select()
		.from(projects)
		.where(and(eq(projects.kind, kind), eq(projects.slug, slug), eq(projects.status, "published")))
		.limit(1);
	return row ?? null;
}

/** Form/API shape → columns: only the active kind's details are stored, normalized. */
function projectColumns({ product, work, contentJson, ...input }: ProjectInput) {
	let details: ProjectDetails;
	if (input.kind === "product") {
		const priced = PRICED_MODELS.has(product.pricingModel);
		details = {
			...product,
			priceCents: priced ? product.priceCents : null,
			billingPeriod: product.pricingModel === "subscription" ? product.billingPeriod : null,
		};
	} else {
		details = work;
	}
	return { ...input, details, contentJson: JSON.stringify(contentJson), updatedAt: new Date() };
}

async function nextSortOrder(db: Db, kind: ProjectKind): Promise<number> {
	const [{ maxOrder }] = await db
		.select({ maxOrder: sql<number>`COALESCE(MAX(${projects.sortOrder}), -1)` })
		.from(projects)
		.where(eq(projects.kind, kind));
	return maxOrder + 1;
}

export async function createProject(db: Db, input: ProjectInput): Promise<Project> {
	const [created] = await db
		.insert(projects)
		.values({ ...projectColumns(input), sortOrder: await nextSortOrder(db, input.kind) })
		.returning();
	return created;
}

export async function updateProject(db: Db, id: number, input: ProjectInput): Promise<Project | null> {
	const existing = await getProjectById(db, id);
	if (!existing) return null;
	// Moving to the other kind appends it there instead of keeping a stale position
	const sortOrder = existing.kind === input.kind ? existing.sortOrder : await nextSortOrder(db, input.kind);
	const [updated] = await db
		.update(projects)
		.set({ ...projectColumns(input), sortOrder })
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
