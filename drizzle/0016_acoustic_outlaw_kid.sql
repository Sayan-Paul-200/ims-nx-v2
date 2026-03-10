ALTER TABLE "user_credentials" ADD COLUMN "two_factor_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user_credentials" ADD COLUMN "two_factor_code" text;--> statement-breakpoint
ALTER TABLE "user_credentials" ADD COLUMN "session_id" varchar(255);