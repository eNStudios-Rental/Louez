CREATE TABLE `daily_device_stats` (
	`id` varchar(21) NOT NULL,
	`store_id` varchar(21) NOT NULL,
	`date` timestamp NOT NULL,
	`device_type` enum('mobile','tablet','desktop','bot','other') NOT NULL DEFAULT 'desktop',
	`device_os_type` enum('ios','android','windows','macos','linux','chromeos','other') NOT NULL DEFAULT 'other',
	`device_browser_type` enum('chrome','safari','firefox','edge','opera','other') NOT NULL DEFAULT 'other',
	`visitors` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `daily_device_stats_id` PRIMARY KEY(`id`),
	CONSTRAINT `daily_device_stats_unique` UNIQUE(`store_id`,`date`,`device_type`,`device_os_type`,`device_browser_type`)
);
--> statement-breakpoint
ALTER TABLE `page_views` ADD `device_os_type` enum('ios','android','windows','macos','linux','chromeos','other') DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE `page_views` ADD `device_browser_type` enum('chrome','safari','firefox','edge','opera','other') DEFAULT 'other' NOT NULL;--> statement-breakpoint
CREATE INDEX `daily_device_stats_store_date_idx` ON `daily_device_stats` (`store_id`,`date`);