CREATE TABLE `devices` (
	`id` text PRIMARY KEY NOT NULL,
	`room` text NOT NULL,
	`name` text NOT NULL,
	`saved` text,
	`seen` integer NOT NULL
);
