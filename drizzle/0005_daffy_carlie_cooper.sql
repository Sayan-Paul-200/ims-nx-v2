CREATE TABLE "project_gst_percentage" (
	"project" uuid,
	"gst_percentage" uuid,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "project_gst_percentage_project_gst_percentage_pk" PRIMARY KEY("project","gst_percentage")
);
--> statement-breakpoint
ALTER TABLE "invoice" DROP CONSTRAINT "invoice_gst_percentage_id_gst_percentage_applicable_id_fk";
--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "gst_percentage_value" numeric(5, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "project_gst_percentage" ADD CONSTRAINT "project_gst_percentage_project_project_id_fk" FOREIGN KEY ("project") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_gst_percentage" ADD CONSTRAINT "project_gst_percentage_gst_percentage_gst_percentage_applicable_id_fk" FOREIGN KEY ("gst_percentage") REFERENCES "public"."gst_percentage_applicable"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" DROP COLUMN "gst_percentage_id";