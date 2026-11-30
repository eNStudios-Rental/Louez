ALTER TABLE `inventory_audit_records` MODIFY COLUMN `condition` enum('good','worn','damaged','missing');--> statement-breakpoint
ALTER TABLE `inventory_audit_records` ADD `photo_urls` json;--> statement-breakpoint
ALTER TABLE `inventory_audits` ADD `started_at` timestamp;--> statement-breakpoint
ALTER TABLE `inventory_audits` ADD `completed_at` timestamp;