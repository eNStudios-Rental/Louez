ALTER TABLE `page_views` MODIFY COLUMN `device_type` enum('mobile','tablet','desktop','bot','other') DEFAULT 'desktop';--> statement-breakpoint
ALTER TABLE `daily_stats` ADD `bot_visitors` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `daily_stats` ADD `other_visitors` int DEFAULT 0 NOT NULL;