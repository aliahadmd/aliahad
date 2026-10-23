import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { checkContactToken } from "../../app/lib/contact.server";
import { createInquiry } from "../../app/lib/data/inquiries.server";
import { getPublishedProject } from "../../app/lib/data/projects.server";
import { getDb } from "../../app/lib/db.server";
import { productDetails } from "../../app/lib/project-details";
import { contactInputSchema, type ContactInput } from "../../app/lib/schemas";
import { signHmac } from "../../app/lib/session.server";
import { clientIp, rateLimit } from "./rate-limit";

export const contactRoutes = new Hono<{ Bindings: Env }>();

/**
 * Public inquiry form (/contact). The message is stored first (the admin
 * Inquiries page is the record), then the admin gets an email whose
 * Reply-To is the visitor, so replying is one click. Visitors are never
 * emailed: the form can't be used to send mail to arbitrary addresses.
 */
contactRoutes.post("/", rateLimit("CONTACT_RATE_LIMITER"), zValidator("json", contactInputSchema), async (c) => {
	const input = c.req.valid("json");

	// Bots: a filled honeypot or an instant submit gets a quiet "sent"
	if (input.website) return c.json({ ok: true });
	const token = await checkContactToken(c.env.SESSION_SECRET, input.token);
	if (token === "too-fast") return c.json({ ok: true });
	if (token !== "ok") {
		return c.json({ error: "This form has expired. Reload the page and try again." }, 400);
	}

	const db = getDb(c.env);
	// Only a published product taking inquiries can be named; anything else
	// becomes a general message
	const product = input.product ? await getPublishedProject(db, "product", input.product) : null;
	const subject = product && productDetails(product.details).acceptsInquiries ? product : null;

	const inquiry = await createInquiry(db, {
		name: input.name,
		email: input.email,
		company: input.company,
		teamSize: input.teamSize,
		message: input.message,
		projectId: subject?.id ?? null,
		projectName: subject?.name ?? null,
		ipHash: await signHmac(c.env.SESSION_SECRET, `contact:${clientIp(c)}`),
	});

	c.executionCtx.waitUntil(
		notifyAdmin(c.env, new URL(c.req.url).host, input, subject?.name ?? null).catch((error) => {
			// The inquiry is saved either way; the admin sees it in /admin/inquiries
			console.error("Inquiry email failed:", inquiry.id, error instanceof Error ? error.message : error);
		}),
	);
	return c.json({ ok: true }, 201);
});

async function notifyAdmin(env: Env, host: string, input: ContactInput, productName: string | null) {
	if (!env.EMAIL || !env.ADMIN_EMAIL || !env.AUTH_EMAIL_FROM) return;
	const about = productName ? ` about ${productName}` : "";
	const lines = [
		`${input.name} <${input.email}> sent a message${about}.`,
		input.company ? `Company: ${input.company}` : null,
		input.teamSize ? `Team size: ${input.teamSize}` : null,
		"",
		input.message,
		"",
		`Reply to this email to answer, or see https://${host}/admin/inquiries`,
	];
	await env.EMAIL.send({
		to: env.ADMIN_EMAIL,
		from: env.AUTH_EMAIL_FROM,
		replyTo: input.email,
		// Header-safe: the schema trims, but names could still carry newlines
		subject: `New inquiry${about} from ${input.name}`.replace(/[\r\n]+/g, " ").slice(0, 200),
		text: lines.filter((line) => line !== null).join("\n"),
	});
}
