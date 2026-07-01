import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { updateSettings } from "../../app/lib/data/settings.server";
import { getDb } from "../../app/lib/db.server";
import { settingsInputSchema } from "../../app/lib/schemas";

export const adminSettingsRoutes = new Hono<{ Bindings: Env }>();

adminSettingsRoutes.put("/", zValidator("json", settingsInputSchema), async (c) => {
	const settings = await updateSettings(getDb(c.env), c.req.valid("json"));
	return c.json(settings);
});
