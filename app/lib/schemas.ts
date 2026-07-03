import { z } from "zod";
import { ABOUT_SECTIONS } from "../../database/schema";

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

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Empty string (or null) becomes null; anything else must be a valid URL.
 * Accepting null keeps the schema idempotent: react-hook-form's zodResolver
 * submits already-transformed values, which the API validates again.
 */
const optionalUrl = z
	.union([z.null(), z.literal(""), z.url("Must be a valid URL")])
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

export const postInputSchema = z.object({
	title: z.string().trim().min(1, "Title is required").max(200),
	slug: z
		.string()
		.trim()
		.min(1, "Slug is required")
		.max(200)
		.regex(slugPattern, "Lowercase letters, numbers and hyphens only"),
	excerpt: optionalText(500),
	content: z.string(),
	status: z.enum(["draft", "published"]),
});

export const projectInputSchema = z.object({
	name: z.string().trim().min(1, "Name is required").max(100),
	tagline: z.string().trim().max(200),
	url: optionalUrl,
});

export const reorderSchema = z.object({
	ids: z.array(z.number().int()).min(1),
});

export const settingsInputSchema = z.object({
	displayName: z.string().trim().max(100),
	bio: z.string().trim().max(1000),
	avatarKey: z.string().nullable(),
	xUrl: optionalUrl,
	youtubeUrl: optionalUrl,
	githubUrl: optionalUrl,
	whatsappUrl: optionalUrl,
	facebookUrl: optionalUrl,
	email: optionalEmail,
});

export const aboutTextSchema = z.object({
	about: z.string(),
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
export type AboutTextInput = z.infer<typeof aboutTextSchema>;
export type AboutEntryFormValues = z.input<typeof aboutEntryInputSchema>;
export type AboutEntryInput = z.output<typeof aboutEntryInputSchema>;
export type PostFormValues = z.input<typeof postInputSchema>;
export type PostInput = z.output<typeof postInputSchema>;
export type ProjectFormValues = z.input<typeof projectInputSchema>;
export type ProjectInput = z.output<typeof projectInputSchema>;
export type SettingsFormValues = z.input<typeof settingsInputSchema>;
export type SettingsInput = z.output<typeof settingsInputSchema>;
