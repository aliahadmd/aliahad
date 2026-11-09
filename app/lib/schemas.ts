import { z } from "zod";
import {
	ABOUT_SECTIONS,
	PROJECT_ACTIONS,
	PROJECT_STATUSES,
} from "../../database/schema";
import {
	MAX_HIGHLIGHT_LABEL,
	MAX_HIGHLIGHT_VALUE,
	MAX_HIGHLIGHTS,
	MAX_LINKS,
	MAX_TAGS,
} from "./project-details";
import { isStoredContent, MAX_CONTENT_JSON_LENGTH, type StoredContent } from "./editor/format";

/**
 * Shared validation: react-hook-form (zodResolver) on the client and
 * @hono/zod-validator on the API validate with the same schemas.
 */

const emailAddress = z
	.string()
	.trim()
	.min(1, "Email is required")
	.max(254)
	.refine((value) => z.email().safeParse(value).success, "Must be a valid email address")
	.transform((value) => value.toLowerCase());

export const requestCodeSchema = z.object({
	email: emailAddress,
});

export const otpCodeSchema = z.object({
	code: z
		.string()
		.trim()
		.regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export const verifyCodeSchema = requestCodeSchema.extend({
	code: otpCodeSchema.shape.code,
});

/**
 * Hyphen-separated runs of lowercase letters (any script), combining marks
 * and decimal digits, so Bangla/Chinese titles get real slugs. Keep in sync
 * with SLUG_UNSAFE in ~/lib/slugify.
 */
export const slugPattern =
	/^[\p{Ll}\p{Lo}\p{Lm}\p{M}\p{Nd}]+(?:-[\p{Ll}\p{Lo}\p{Lm}\p{M}\p{Nd}]+)*$/u;

/** Only http(s) links are stored; javascript:, data: etc. are rejected. */
const webUrl = z.url({ protocol: /^https?$/, error: "Must be a valid http(s) URL" });

/**
 * Empty string (or null) becomes null; anything else must be a valid URL.
 * Accepting null keeps the schema idempotent: react-hook-form's zodResolver
 * submits already-transformed values, which the API validates again.
 */
const optionalUrl = z
	.union([z.null(), z.literal(""), webUrl])
	.transform((value) => value || null);

/** Empty/whitespace-only string (or null) becomes null; idempotent as above. */
const optionalText = (max: number) =>
	z
		.union([z.null(), z.string().trim().max(max)])
		.transform((value) => value || null);

/** Empty string (or null) becomes null; anything else must be a valid email. */
const optionalEmail = z
	.union([z.null(), z.literal(""), z.email("Must be a valid email address")])
	.transform((value) => value || null);

const optionalProjectAction = z
	.union([z.enum(PROJECT_ACTIONS), z.literal(""), z.null()])
	.transform((value) => value || null);

const storedContentSchema = z
	.custom<StoredContent>(isStoredContent, "Invalid document")
	.refine(
		(value) => JSON.stringify(value).length <= MAX_CONTENT_JSON_LENGTH,
		"The post is too large to save",
	);

/**
 * The editor document is required (no markdown-only saves any more). The
 * form value starts as null until the editor has loaded, so null is
 * accepted as *input* and rejected with a message; output is never null.
 */
const requiredDocumentSchema = storedContentSchema
	.nullable()
	.refine((value) => value !== null, "The editor hasn't finished loading — try again")
	.transform((value) => value as StoredContent);

export const postInputSchema = z.object({
	title: z.string().trim().min(1, "Title is required").max(200),
	slug: z
		.string()
		.trim()
		.min(1, "Slug is required")
		.max(200)
		.regex(slugPattern, "Lowercase letters, numbers and single hyphens only"),
	excerpt: optionalText(500),
	// Markdown export of the document (summaries, backups); see posts.content
	content: z.string().max(200_000),
	// The editor document itself (source of truth)
	contentJson: requiredDocumentSchema,
	status: z.enum(["draft", "published"]),
	featured: z.boolean(),
});

/** Body of the PUT …/:id/featured toggles (posts and projects). */
export const featuredToggleSchema = z.object({
	featured: z.boolean(),
});

const projectDetailsSchema = z.object({
	role: optionalText(80),
	period: optionalText(40),
	client: optionalText(80),
});

const highlightSchema = z.object({
	value: z.string().trim().min(1, "Add a value").max(MAX_HIGHLIGHT_VALUE),
	label: z.string().trim().min(1, "Add a label").max(MAX_HIGHLIGHT_LABEL),
});

const projectLinkSchema = z.object({
	label: z.string().trim().min(1, "Add a label").max(40),
	url: webUrl,
});

export const projectInputSchema = z
	.object({
		name: z.string().trim().min(1, "Name is required").max(100),
		slug: z
			.string()
			.trim()
			.min(1, "Slug is required")
			.max(120)
			.regex(slugPattern, "Lowercase letters, numbers and single hyphens only"),
		tagline: z.string().trim().max(200),
		url: optionalUrl,
		action: optionalProjectAction,
		status: z.enum(PROJECT_STATUSES),
		featured: z.boolean(),
		coverKey: z
			.string()
			.trim()
			.max(200)
			.regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Invalid image key")
			.nullable(),
		content: z.string().max(200_000),
		contentJson: requiredDocumentSchema,
		tags: z
			.array(z.string().trim().min(1).max(32))
			.max(MAX_TAGS, `Up to ${MAX_TAGS} tags`)
			.refine((tags) => new Set(tags.map((tag) => tag.toLowerCase())).size === tags.length, "Tags must be unique"),
		links: z.array(projectLinkSchema).max(MAX_LINKS, `Up to ${MAX_LINKS} links`),
		highlights: z.array(highlightSchema).max(MAX_HIGHLIGHTS, `Up to ${MAX_HIGHLIGHTS} highlights`),
		details: projectDetailsSchema,
	})
	.superRefine((project, context) => {
		const issue = (path: (string | number)[], message: string) =>
			context.addIssue({ code: "custom", path, message });
		if (project.action && !project.url) {
			issue(["url"], "A destination URL is required for this button");
		}
		if (project.url && !project.action) {
			issue(["action"], "Choose what the button says");
		}
	});

export const reorderSchema = z.object({
	ids: z.array(z.number().int()).min(1),
});

export const settingsInputSchema = z.object({
	displayName: z.string().trim().max(100),
	bio: z.string().trim().max(1000),
	avatarKey: z
		.string()
		.trim()
		.max(200)
		.regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Invalid image key")
		.nullable(),
	xUrl: optionalUrl,
	youtubeUrl: optionalUrl,
	githubUrl: optionalUrl,
	whatsappUrl: optionalUrl,
	facebookUrl: optionalUrl,
	email: optionalEmail,
});

export const aboutTextSchema = z.object({
	// Markdown export (backup, media-reference scans)
	about: z.string().max(200_000),
	aboutJson: requiredDocumentSchema,
});

/** Unpublished About edits (Save draft / Preview). */
export const aboutDraftSchema = z.object({
	aboutJson: requiredDocumentSchema,
});

export const aboutEntryInputSchema = z.object({
	section: z.enum(ABOUT_SECTIONS),
	title: z.string().trim().min(1, "Title is required").max(200),
	subtitle: z.string().trim().max(500),
	url: optionalUrl,
	period: optionalText(100),
});

export type RequestCodeValues = z.infer<typeof requestCodeSchema>;
export type OtpCodeValues = z.infer<typeof otpCodeSchema>;
export type VerifyCodeValues = z.infer<typeof verifyCodeSchema>;
export type AboutTextInput = z.output<typeof aboutTextSchema>;
export type AboutDraftInput = z.output<typeof aboutDraftSchema>;
export type AboutEntryFormValues = z.input<typeof aboutEntryInputSchema>;
export type AboutEntryInput = z.output<typeof aboutEntryInputSchema>;
export type PostFormValues = z.input<typeof postInputSchema>;
export type PostInput = z.output<typeof postInputSchema>;
export type ProjectFormValues = z.input<typeof projectInputSchema>;
export type ProjectInput = z.output<typeof projectInputSchema>;
export type SettingsFormValues = z.input<typeof settingsInputSchema>;
export type SettingsInput = z.output<typeof settingsInputSchema>;
