CREATE TABLE `inquiries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`company` text,
	`team_size` text,
	`message` text NOT NULL,
	`project_id` integer,
	`project_name` text,
	`status` text DEFAULT 'new' NOT NULL,
	`ip_hash` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE `projects` ADD `slug` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `cover_key` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `content_json` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `content` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `tags` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `links` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `highlights` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `details` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Backfill: slugs from names and a real updated_at, before the unique index
UPDATE `projects` SET `slug` = lower(replace(trim(`name`), ' ', '-')), `updated_at` = unixepoch();--> statement-breakpoint
CREATE UNIQUE INDEX `projects_kind_slug_unique` ON `projects` (`kind`,`slug`);