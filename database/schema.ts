import { sql } from "drizzle-orm";
import { integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { Highlight, ProjectDetails, ProjectLink } from "../app/lib/project-details";

export const posts = sqliteTable("posts", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	slug: text("slug").notNull().unique(),
	title: text("title").notNull(),
	// Markdown. For editor-authored posts this is a derived export (RSS
	// summaries, media-reference scans, a readable backup); `contentJson` is
	// the source of truth. Legacy posts have only this.
	content: text("content").notNull().default(""),
	// Tiptap document as `{ version, doc }` (~/lib/editor/extensions); null for
	// legacy markdown-only posts, which convert on their next save.
	contentJson: text("content_json"),
	excerpt: text("excerpt"),
	status: text("status", { enum: ["draft", "published"] })
		.notNull()
		.default("draft"),
	publishedAt: integer("published_at", { mode: "timestamp" }),
	createdAt: integer("created_at", { mode: "timestamp" })
		.notNull()
		.$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" })
		.notNull()
		.$defaultFn(() => new Date()),
		likesCount: integer("likes_count").notNull().default(0),
	// Listed on the home page (when published)
	featured: integer("featured", { mode: "boolean" }).notNull().default(false),
});

export const PROJECT_KINDS = ["product", "work"] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];

export const PROJECT_ACTIONS = [
	"view",
	"demo",
	"case-study",
	"buy",
	"subscribe",
	"download",
] as const;
export type ProjectAction = (typeof PROJECT_ACTIONS)[number];

/** Which call-to-action verbs each project kind may use. */
export const PROJECT_ACTIONS_BY_KIND = {
	product: ["buy", "subscribe", "download"],
	work: ["view", "demo", "case-study"],
} as const satisfies Record<ProjectKind, readonly ProjectAction[]>;

export const PROJECT_STATUSES = ["draft", "published"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const projects = sqliteTable("projects", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	// Detail page lives at /products/<slug> or /work/<slug>
	slug: text("slug").notNull().default(""),
	name: text("name").notNull(),
	tagline: text("tagline").notNull().default(""),
	// Primary call-to-action destination (external); null = no button
	url: text("url"),
	kind: text("kind", { enum: PROJECT_KINDS }).notNull().default("work"),
	action: text("action", { enum: PROJECT_ACTIONS }),
	status: text("status", { enum: PROJECT_STATUSES }).notNull().default("draft"),
	sortOrder: integer("sort_order").notNull().default(0),
	// Shown on the home page (when published); the rest live on /products, /work
	featured: integer("featured", { mode: "boolean" }).notNull().default(false),
	// R2 key of the cover image (hero, link previews)
	coverKey: text("cover_key"),
	// Body: editor document (source of truth) + markdown export, as for posts
	contentJson: text("content_json"),
	content: text("content").notNull().default(""),
	tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default([]),
	links: text("links", { mode: "json" }).$type<ProjectLink[]>().notNull().default([]),
	highlights: text("highlights", { mode: "json" }).$type<Highlight[]>().notNull().default([]),
	// Kind-specific fields (~/lib/project-details): pricing for products,
	// role/period/client for work
	details: text("details", { mode: "json" }).$type<ProjectDetails>().notNull().default({}),
	// Constant DB default (SQLite can't ALTER-add a computed one); every
	// write sets it explicitly
	updatedAt: integer("updated_at", { mode: "timestamp" })
		.notNull()
		.default(sql`0`),
}, (table) => [uniqueIndex("projects_kind_slug_unique").on(table.kind, table.slug)]);

export const INQUIRY_STATUSES = ["new", "replied", "archived"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

/** "Contact to buy" / general contact messages (public form → admin inbox). */
export const inquiries = sqliteTable("inquiries", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	name: text("name").notNull(),
	email: text("email").notNull(),
	company: text("company"),
	// Free-text range like "11–50"; optional
	teamSize: text("team_size"),
	message: text("message").notNull(),
	// The product asked about (kept as a snapshot name in case it's deleted)
	projectId: integer("project_id").references(() => projects.id, { onDelete: "set null" }),
	projectName: text("project_name"),
	status: text("status", { enum: INQUIRY_STATUSES }).notNull().default("new"),
	// HMAC of the sender IP (abuse tracing without storing the address)
	ipHash: text("ip_hash"),
	createdAt: integer("created_at", { mode: "timestamp" })
		.notNull()
		.$defaultFn(() => new Date()),
});

export const settings = sqliteTable("settings", {
	// single-row table: id is always 1
	id: integer("id").primaryKey(),
	displayName: text("display_name").notNull().default(""),
	bio: text("bio").notNull().default(""),
	// Long-form "about me": the published editor document + its markdown
	// export, as for posts. Edits are saved as a draft (about_draft_json,
	// admin-only preview) until published.
	about: text("about").notNull().default(""),
	aboutJson: text("about_json"),
	aboutDraftJson: text("about_draft_json"),
	aboutDraftSavedAt: integer("about_draft_saved_at", { mode: "timestamp" }),
	aboutPublishedAt: integer("about_published_at", { mode: "timestamp" }),
	avatarKey: text("avatar_key"),
	xUrl: text("x_url"),
	youtubeUrl: text("youtube_url"),
	githubUrl: text("github_url"),
	whatsappUrl: text("whatsapp_url"),
	facebookUrl: text("facebook_url"),
	email: text("email"),
});

export const authChallenges = sqliteTable("auth_challenges", {
	id: text("id").primaryKey(),
	email: text("email").notNull(),
	codeHash: text("code_hash").notNull(),
	expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	usedAt: integer("used_at", { mode: "timestamp" }),
	attempts: integer("attempts").notNull().default(0),
	requestIp: text("request_ip"),
	userAgent: text("user_agent"),
	createdAt: integer("created_at", { mode: "timestamp" })
		.notNull()
		.$defaultFn(() => new Date()),
});

/** One row per (post, visitor) so a visitor can like a post only once. */
export const postLikes = sqliteTable(
	"post_likes",
	{
		postId: integer("post_id")
			.notNull()
			.references(() => posts.id, { onDelete: "cascade" }),
		// HMAC of the visitor IP; the raw address is never stored
		visitorHash: text("visitor_hash").notNull(),
		createdAt: integer("created_at", { mode: "timestamp" })
			.notNull()
			.$defaultFn(() => new Date()),
	},
	(table) => [primaryKey({ columns: [table.postId, table.visitorHash] })],
);

/** Server-side record of each admin session so logout can revoke it. */
export const adminSessions = sqliteTable("admin_sessions", {
	id: text("id").primaryKey(),
	email: text("email").notNull(),
	createdAt: integer("created_at", { mode: "timestamp" })
		.notNull()
		.$defaultFn(() => new Date()),
	expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	revokedAt: integer("revoked_at", { mode: "timestamp" }),
});

export const ABOUT_SECTIONS = ["work", "education", "skills", "awards", "languages"] as const;
export type AboutSection = (typeof ABOUT_SECTIONS)[number];

export const aboutEntries = sqliteTable("about_entries", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	section: text("section", { enum: ABOUT_SECTIONS }).notNull(),
	title: text("title").notNull(),
	subtitle: text("subtitle").notNull().default(""),
	// external link for the title (e.g. company or institution site)
	url: text("url"),
	// free-text date range shown right-aligned, e.g. "Nov 2022 – Jul 2025"
	period: text("period"),
	sortOrder: integer("sort_order").notNull().default(0),
});

export type Post = typeof posts.$inferSelect;
export type Project = typeof projects.$inferSelect;
/** A project without its page body or lists: what rows, menus and the public layout carry. */
export type ProjectSummary = Omit<Project, "content" | "contentJson" | "tags" | "links" | "highlights">;
export type Inquiry = typeof inquiries.$inferSelect;
export type Settings = typeof settings.$inferSelect;
/**
 * The profile part of settings: what the public layout loads on every page.
 * The About text (and its unpublished draft) is loaded only where needed.
 */
export type SiteSettings = Omit<
	Settings,
	"about" | "aboutJson" | "aboutDraftJson" | "aboutDraftSavedAt" | "aboutPublishedAt"
>;
export type AuthChallenge = typeof authChallenges.$inferSelect;
export type AboutEntry = typeof aboutEntries.$inferSelect;
export type AdminSession = typeof adminSessions.$inferSelect;
