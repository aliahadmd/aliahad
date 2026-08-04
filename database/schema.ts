import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const posts = sqliteTable("posts", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	slug: text("slug").notNull().unique(),
	title: text("title").notNull(),
	content: text("content").notNull().default(""),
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

export const PROJECT_STATUSES = ["draft", "published"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const projects = sqliteTable("projects", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	name: text("name").notNull(),
	tagline: text("tagline").notNull().default(""),
	// null = plain entry; non-null = external link rendered with an arrow icon
	url: text("url"),
	kind: text("kind", { enum: PROJECT_KINDS }).notNull().default("work"),
	action: text("action", { enum: PROJECT_ACTIONS }),
	status: text("status", { enum: PROJECT_STATUSES }).notNull().default("draft"),
	sortOrder: integer("sort_order").notNull().default(0),
});

export const settings = sqliteTable("settings", {
	// single-row table: id is always 1
	id: integer("id").primaryKey(),
	displayName: text("display_name").notNull().default(""),
	bio: text("bio").notNull().default(""),
	// long-form "about me" markdown rendered on /about
	about: text("about").notNull().default(""),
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
export type Settings = typeof settings.$inferSelect;
export type AuthChallenge = typeof authChallenges.$inferSelect;
export type AboutEntry = typeof aboutEntries.$inferSelect;
