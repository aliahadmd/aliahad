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

export const projects = sqliteTable("projects", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	name: text("name").notNull(),
	tagline: text("tagline").notNull().default(""),
	// null = plain entry; non-null = external link rendered with an arrow icon
	url: text("url"),
	sortOrder: integer("sort_order").notNull().default(0),
});

export const settings = sqliteTable("settings", {
	// single-row table: id is always 1
	id: integer("id").primaryKey(),
	displayName: text("display_name").notNull().default(""),
	bio: text("bio").notNull().default(""),
	avatarKey: text("avatar_key"),
	xUrl: text("x_url"),
	youtubeUrl: text("youtube_url"),
	githubUrl: text("github_url"),
});

export type Post = typeof posts.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Settings = typeof settings.$inferSelect;
