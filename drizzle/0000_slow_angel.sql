CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`room` text NOT NULL,
	`name` text NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	`media_key` text,
	`name` text,
	`size` integer DEFAULT 0 NOT NULL,
	`type` text,
	`position` real DEFAULT 0 NOT NULL,
	`playing` integer DEFAULT 0 NOT NULL,
	`updated` integer NOT NULL,
	`version` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `uploads` (
	`id` text PRIMARY KEY NOT NULL,
	`room` text NOT NULL,
	`key` text NOT NULL,
	`upload_id` text NOT NULL,
	`name` text NOT NULL,
	`size` integer NOT NULL,
	`type` text NOT NULL,
	`parts` text DEFAULT '[]' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_upload` ON `uploads` (`room`);