CREATE INDEX "idx_projects_created_at" ON "project" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_projects_mode_id" ON "project" USING btree ("mode_of_project");