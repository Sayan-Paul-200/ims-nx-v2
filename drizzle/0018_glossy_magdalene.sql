ALTER TABLE "milestone" ADD COLUMN "percentage" numeric(5, 2) DEFAULT '0.00';--> statement-breakpoint
ALTER TABLE "milestone" ADD CONSTRAINT "milestone_name_unique" UNIQUE("name");