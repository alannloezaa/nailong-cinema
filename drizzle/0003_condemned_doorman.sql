CREATE TABLE `control_sequences` (
	`id` text PRIMARY KEY NOT NULL,
	`seq` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `upload_parts` (
	`id` text PRIMARY KEY NOT NULL,
	`upload` text NOT NULL,
	`part` integer NOT NULL,
	`etag` text NOT NULL,
	`digest` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `rooms` ADD `fingerprint` text;--> statement-breakpoint
ALTER TABLE `uploads` ADD `fingerprint` text DEFAULT '' NOT NULL;