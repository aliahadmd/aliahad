import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import {
	createProject,
	deleteProject,
	reorderProjects,
	setProjectFeatured,
	updateProject,
} from "../../app/lib/data/projects.server";
import { getDb } from "../../app/lib/db.server";
import { isUniqueConstraintError } from "./errors";
import { featuredToggleSchema, projectInputSchema, reorderSchema } from "../../app/lib/schemas";

export const adminProjectRoutes = new Hono<{ Bindings: Env }>();

const SLUG_TAKEN = { error: "That slug is already used by another project of this type" } as const;

adminProjectRoutes.post("/", zValidator("json", projectInputSchema), async (c) => {
	try {
		const project = await createProject(getDb(c.env), c.req.valid("json"));
		return c.json({ id: project.id, slug: project.slug }, 201);
	} catch (err) {
		if (isUniqueConstraintError(err)) return c.json(SLUG_TAKEN, 409);
		throw err;
	}
});

// Must be registered before "/:id" so "reorder" is not captured as an id
adminProjectRoutes.put("/reorder", zValidator("json", reorderSchema), async (c) => {
	if (!(await reorderProjects(getDb(c.env), c.req.valid("json").ids))) {
		return c.json({ error: "ids must be distinct projects of one kind" }, 400);
	}
	return c.json({ ok: true });
});

adminProjectRoutes.put("/:id", zValidator("json", projectInputSchema), async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	try {
		const project = await updateProject(getDb(c.env), id, c.req.valid("json"));
		if (!project) {
			return c.json({ error: "Not found" }, 404);
		}
		return c.json({ id: project.id, slug: project.slug });
	} catch (err) {
		if (isUniqueConstraintError(err)) return c.json(SLUG_TAKEN, 409);
		throw err;
	}
});

adminProjectRoutes.put("/:id/featured", zValidator("json", featuredToggleSchema), async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	if (!(await setProjectFeatured(getDb(c.env), id, c.req.valid("json").featured))) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json({ ok: true });
});

adminProjectRoutes.delete("/:id", async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	const deleted = await deleteProject(getDb(c.env), id);
	if (!deleted) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json({ ok: true });
});
