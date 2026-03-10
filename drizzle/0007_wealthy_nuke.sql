ALTER TABLE "invoice" ADD COLUMN "accountant_action_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "accountant_action_by" uuid;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_accountant_action_by_users_id_fk" FOREIGN KEY ("accountant_action_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;