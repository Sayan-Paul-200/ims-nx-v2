CREATE TABLE "project_bill_category" (
	"project" uuid,
	"bill_category" uuid,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "project_bill_category_project_bill_category_pk" PRIMARY KEY("project","bill_category")
);
--> statement-breakpoint
CREATE TABLE "project_milestone" (
	"project" uuid,
	"milestone" uuid,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "project_milestone_project_milestone_pk" PRIMARY KEY("project","milestone")
);
--> statement-breakpoint
ALTER TABLE "project_bill_category" ADD CONSTRAINT "project_bill_category_project_project_id_fk" FOREIGN KEY ("project") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_bill_category" ADD CONSTRAINT "project_bill_category_bill_category_bill_category_id_fk" FOREIGN KEY ("bill_category") REFERENCES "public"."bill_category"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_milestone" ADD CONSTRAINT "project_milestone_project_project_id_fk" FOREIGN KEY ("project") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_milestone" ADD CONSTRAINT "project_milestone_milestone_milestone_id_fk" FOREIGN KEY ("milestone") REFERENCES "public"."milestone"("id") ON DELETE no action ON UPDATE no action;