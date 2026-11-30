CREATE TABLE `inventory_audit_assignees` (
	`id` varchar(21) NOT NULL,
	`inventory_audit_id` varchar(21) NOT NULL,
	`user_id` varchar(21) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_audit_assignees_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_audit_assignees_unique` UNIQUE(`inventory_audit_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `inventory_audit_categories` (
	`id` varchar(21) NOT NULL,
	`inventory_audit_id` varchar(21) NOT NULL,
	`category_id` varchar(21) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_audit_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_audit_categories_unique` UNIQUE(`inventory_audit_id`,`category_id`)
);
--> statement-breakpoint
CREATE TABLE `inventory_audit_products` (
	`id` varchar(21) NOT NULL,
	`inventory_audit_id` varchar(21) NOT NULL,
	`product_id` varchar(21) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_audit_products_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_audit_products_unique` UNIQUE(`inventory_audit_id`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `inventory_audits` (
	`id` varchar(21) NOT NULL,
	`store_id` varchar(21) NOT NULL,
	`title` varchar(255),
	`scheduled_date` date NOT NULL,
	`created_by` varchar(21) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_audits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `inventory_audit_assignees` ADD CONSTRAINT `inventory_audit_assignees_inventory_audit_id_inventory_audits_id_fk` FOREIGN KEY (`inventory_audit_id`) REFERENCES `inventory_audits`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_audit_categories` ADD CONSTRAINT `inventory_audit_categories_inventory_audit_id_inventory_audits_id_fk` FOREIGN KEY (`inventory_audit_id`) REFERENCES `inventory_audits`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_audit_products` ADD CONSTRAINT `inventory_audit_products_inventory_audit_id_inventory_audits_id_fk` FOREIGN KEY (`inventory_audit_id`) REFERENCES `inventory_audits`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `inventory_audit_assignees_user_idx` ON `inventory_audit_assignees` (`user_id`);--> statement-breakpoint
CREATE INDEX `inventory_audit_categories_category_idx` ON `inventory_audit_categories` (`category_id`);--> statement-breakpoint
CREATE INDEX `inventory_audit_products_product_idx` ON `inventory_audit_products` (`product_id`);--> statement-breakpoint
CREATE INDEX `inventory_audits_store_date_idx` ON `inventory_audits` (`store_id`,`scheduled_date`);
