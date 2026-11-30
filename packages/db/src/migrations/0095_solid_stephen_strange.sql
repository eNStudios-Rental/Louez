CREATE TABLE `inventory_audit_product_snapshots` (
	`id` varchar(21) NOT NULL,
	`inventory_audit_id` varchar(21) NOT NULL,
	`product_id` varchar(21) NOT NULL,
	`product_name` varchar(255) NOT NULL,
	`product_image` text,
	`stock_kind` enum('returnable','consumable','untracked') NOT NULL,
	`track_units` boolean NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_audit_product_snapshots_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_audit_product_snapshots_unique` UNIQUE(`inventory_audit_id`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `inventory_audit_records` (
	`id` varchar(21) NOT NULL,
	`product_snapshot_id` varchar(21) NOT NULL,
	`product_unit_id` varchar(21),
	`record_number` int NOT NULL,
	`reference_number` varchar(255),
	`serial_number` varchar(255),
	`condition` enum('good','worn','damaged'),
	`notes` text,
	`checked_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_audit_records_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_audit_records_snapshot_record_unique` UNIQUE(`product_snapshot_id`,`record_number`)
);
--> statement-breakpoint
ALTER TABLE `inventory_audits` ADD `status` enum('pending','in_progress','completed') DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `inventory_audit_product_snapshots` ADD CONSTRAINT `inventory_audit_product_snapshots_inventory_audit_id_inventory_audits_id_fk` FOREIGN KEY (`inventory_audit_id`) REFERENCES `inventory_audits`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_audit_records` ADD CONSTRAINT `inventory_audit_records_product_snapshot_id_inventory_audit_product_snapshots_id_fk` FOREIGN KEY (`product_snapshot_id`) REFERENCES `inventory_audit_product_snapshots`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `inventory_audit_product_snapshots_product_idx` ON `inventory_audit_product_snapshots` (`product_id`);--> statement-breakpoint
CREATE INDEX `inventory_audit_records_product_unit_idx` ON `inventory_audit_records` (`product_unit_id`);