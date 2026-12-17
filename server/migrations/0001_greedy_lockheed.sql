ALTER TABLE `asset_links` ADD `added_by` text;--> statement-breakpoint
ALTER TABLE `asset_links` ADD `is_accepted` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `assets` ADD `added_by` text;--> statement-breakpoint
ALTER TABLE `assets` ADD `is_accepted` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `context_items` ADD `added_by` text;--> statement-breakpoint
ALTER TABLE `context_items` ADD `is_accepted` integer DEFAULT true NOT NULL;