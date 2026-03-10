ALTER TABLE "invoice" ALTER COLUMN "bill_category" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice" ALTER COLUMN "milestone" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice" ALTER COLUMN "state" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice" ALTER COLUMN "invoice_copy" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice" ALTER COLUMN "proof_of_submission" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice" ALTER COLUMN "supporting_documents" SET DATA TYPE varchar(1024);--> statement-breakpoint
ALTER TABLE "invoice" ALTER COLUMN "supporting_documents" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "invoice" ALTER COLUMN "supporting_documents" DROP NOT NULL;