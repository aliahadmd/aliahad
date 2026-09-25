import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import {
	createAboutEntry,
	deleteAboutEntry,
	reorderAboutEntries,
	updateAboutEntry,
	updateAboutText,
} from "../../app/lib/data/about.server";
import { getDb } from "../../app/lib/db.server";
import { aboutEntryInputSchema, aboutTextSchema, reorderSchema } from "../../app/lib/schemas";

export const adminAboutRoutes = new Hono<{ Bindings: Env }>();

adminAboutRoutes.put("/", zValidator("json", aboutTextSchema), async (c) => {
	await updateAboutText(getDb(c.env), c.req.valid("json").about);
	return c.json({ ok: true });
});

adminAboutRoutes.post("/entries", zValidator("json", aboutEntryInputSchema), async (c) => {
	const entry = await createAboutEntry(getDb(c.env), c.req.valid("json"));
	return c.json(entry, 201);
});

// Must be registered before "/entries/:id"
adminAboutRoutes.put("/entries/reorder", zValidator("json", reorderSchema), async (c) => {
	if (!(await reorderAboutEntries(getDb(c.env), c.req.valid("json").ids))) {
		return c.json({ error: "ids must be distinct entries of one section" }, 400);
	}
	return c.json({ ok: true });
});

adminAboutRoutes.put("/entries/:id", zValidator("json", aboutEntryInputSchema), async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	const entry = await updateAboutEntry(getDb(c.env), id, c.req.valid("json"));
	if (!entry) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json(entry);
});

adminAboutRoutes.delete("/entries/:id", async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	const deleted = await deleteAboutEntry(getDb(c.env), id);
	if (!deleted) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json({ ok: true });
});
