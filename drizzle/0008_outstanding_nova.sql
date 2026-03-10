CREATE INDEX "idx_invoices_created_at" ON "invoice" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_invoices_project_id" ON "invoice" USING btree ("project");--> statement-breakpoint
CREATE INDEX "idx_invoices_status_id" ON "invoice" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_invoices_created_by_id" ON "invoice" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_invoices_invoice_date" ON "invoice" USING btree ("invoice_date");--> statement-breakpoint
CREATE INDEX "idx_invoices_project_created_at" ON "invoice" USING btree ("project","created_at");