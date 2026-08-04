ALTER TABLE `projects` ADD `kind` text DEFAULT 'work' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `action` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `status` text DEFAULT 'draft' NOT NULL;--> statement-breakpoint
UPDATE `projects`
SET
	`status` = 'published',
	`action` = CASE WHEN `url` IS NOT NULL THEN 'view' ELSE NULL END;
