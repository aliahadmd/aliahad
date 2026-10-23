import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { deleteInquiry, setInquiryStatus } from "../../app/lib/data/inquiries.server";
import { getDb } from "../../app/lib/db.server";
import { inquiryStatusSchema } from "../../app/lib/schemas";

export const adminInquiryRoutes = new Hono<{ Bindings: Env }>();

adminInquiryRoutes.put("/:id/status", zValidator("json", inquiryStatusSchema), async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	if (!(await setInquiryStatus(getDb(c.env), id, c.req.valid("json").status))) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json({ ok: true });
});

adminInquiryRoutes.delete("/:id", async (c) => {
	const id = Number(c.req.param("id"));
	if (!Number.isInteger(id)) {
		return c.json({ error: "Invalid id" }, 400);
	}
	if (!(await deleteInquiry(getDb(c.env), id))) {
		return c.json({ error: "Not found" }, 404);
	}
	return c.json({ ok: true });
});
