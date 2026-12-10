-- Hand-added: old runs belong to visitors, not worlds, and have no sim day. Clear them
-- (and anything pointing at them) before the NOT NULL columns go in.
DELETE FROM "alerts";--> statement-breakpoint
DELETE FROM "recommendations";--> statement-breakpoint
DELETE FROM "agent_runs";--> statement-breakpoint
ALTER TABLE "access_attempts" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app_settings" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "spend_ledger" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "access_attempts" CASCADE;--> statement-breakpoint
DROP TABLE "app_settings" CASCADE;--> statement-breakpoint
DROP TABLE "spend_ledger" CASCADE;--> statement-breakpoint
ALTER TABLE "visitors" DROP CONSTRAINT "visitors_authUserId_unique";--> statement-breakpoint
DROP INDEX "agent_runs_visitor_id_started_at_index";--> statement-breakpoint
DROP INDEX "agent_runs_started_at_index";--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "world_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "sim_day" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "steps" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_runs_world_id_index" ON "agent_runs" USING btree ("world_id");--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "visitor_id";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "model";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "started_at";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "finished_at";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "input_tokens";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "output_tokens";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "cache_read_tokens";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "cache_write_tokens";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "cost_usd";--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "transcript";--> statement-breakpoint
ALTER TABLE "visitors" DROP COLUMN "auth_user_id";--> statement-breakpoint
ALTER TABLE "visitors" DROP COLUMN "has_access";--> statement-breakpoint
ALTER TABLE "visitors" DROP COLUMN "is_admin";