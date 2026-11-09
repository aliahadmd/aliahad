DROP TABLE `inquiries`;--> statement-breakpoint
DELETE FROM `projects` WHERE `kind` = 'product';--> statement-breakpoint
DROP INDEX `projects_kind_slug_unique`;--> statement-breakpoint
CREATE UNIQUE INDEX `projects_slug_unique` ON `projects` (`slug`);--> statement-breakpoint
ALTER TABLE `projects` DROP COLUMN `kind`;
