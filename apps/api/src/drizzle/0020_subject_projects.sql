ALTER TABLE "app"."projects" ADD COLUMN "is_subject" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."projects" ADD COLUMN "subject_project_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."projects" ADD CONSTRAINT "projects_subject_project_id_projects_id_fk" FOREIGN KEY ("subject_project_id") REFERENCES "app"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "app"."projects" SET "is_subject" = true WHERE "id" IN (SELECT "project_id" FROM "app"."subjects");
