CREATE TABLE "project_activity_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"activity_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"content" text NOT NULL,
	"dedupe_key" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"read_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "project_commitments" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"activity_id" integer,
	"user_id" text NOT NULL,
	"progress" text,
	"blockers" text,
	"commitment" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_activities" ADD COLUMN "title" text;
--> statement-breakpoint
ALTER TABLE "project_activities" ADD COLUMN "expected_result" text;
--> statement-breakpoint
ALTER TABLE "project_activities" ADD COLUMN "status" text;
--> statement-breakpoint
ALTER TABLE "project_activities" ADD COLUMN "position" integer;
--> statement-breakpoint
ALTER TABLE "project_activities" ADD COLUMN "completed_at" timestamp;
--> statement-breakpoint
ALTER TABLE "project_activity_deliveries" ADD COLUMN "content_text" text;
--> statement-breakpoint
ALTER TABLE "project_activity_deliveries" ADD COLUMN "link_url" text;
--> statement-breakpoint
ALTER TABLE "project_activity_deliveries" ADD COLUMN "source" text;
--> statement-breakpoint
ALTER TABLE "project_activity_deliveries" ADD COLUMN "review_status" text;
--> statement-breakpoint
ALTER TABLE "project_activity_deliveries" ADD COLUMN "reviewed_at" timestamp;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "client" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "client_type" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "assumptions" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "project_kind" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "starting_point" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "work_mode" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "hours_per_week" integer;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "coach_summary" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "coach_summary_updated_at" timestamp;
--> statement-breakpoint
ALTER TABLE "specific_objectives" ADD COLUMN "title" text;
--> statement-breakpoint
ALTER TABLE "specific_objectives" ADD COLUMN "expected_achievement" text;
--> statement-breakpoint
ALTER TABLE "specific_objectives" ADD COLUMN "start_date" date;
--> statement-breakpoint
ALTER TABLE "specific_objectives" ADD COLUMN "end_date" date;
--> statement-breakpoint
ALTER TABLE "specific_objectives" ADD COLUMN "status" text;
--> statement-breakpoint
ALTER TABLE "specific_objectives" ADD COLUMN "position" integer;
--> statement-breakpoint
ALTER TABLE "specific_objectives" ADD COLUMN "is_first_charge" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "project_activity_messages" ADD CONSTRAINT "project_activity_messages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "project_activity_messages" ADD CONSTRAINT "project_activity_messages_activity_id_project_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."project_activities"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "project_activity_messages" ADD CONSTRAINT "project_activity_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "project_commitments" ADD CONSTRAINT "project_commitments_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "project_commitments" ADD CONSTRAINT "project_commitments_activity_id_project_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."project_activities"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "project_commitments" ADD CONSTRAINT "project_commitments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "project_activity_messages_dedupe_idx" ON "project_activity_messages" USING btree ("dedupe_key");
--> statement-breakpoint
CREATE INDEX "project_activity_messages_activity_idx" ON "project_activity_messages" USING btree ("activity_id","created_at");
--> statement-breakpoint
CREATE INDEX "project_commitments_project_idx" ON "project_commitments" USING btree ("project_id","created_at");
