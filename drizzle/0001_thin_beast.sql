ALTER TABLE "documents" ADD COLUMN "full_text_status" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "full_text_source" text;