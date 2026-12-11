ALTER TABLE `messages` ADD `kind` text DEFAULT 'text' NOT NULL;--> statement-breakpoint
ALTER TABLE `rooms` ADD `title` text DEFAULT 'Nuestra sala' NOT NULL;