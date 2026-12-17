CREATE TABLE `upload_links` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`asset_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `assets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `asset_links` DROP COLUMN `added_by`;--> statement-breakpoint
ALTER TABLE `asset_links` DROP COLUMN `is_accepted`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `added_by`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `is_accepted`;--> statement-breakpoint
ALTER TABLE `context_items` DROP COLUMN `added_by`;--> statement-breakpoint
ALTER TABLE `context_items` DROP COLUMN `is_accepted`;