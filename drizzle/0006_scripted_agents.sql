CREATE TABLE "workspace_rules" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"text" text NOT NULL,
	"kind" text NOT NULL,
	"applies_to" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "workspace_rules_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "evidence" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "experiments" ADD COLUMN "who_to_ask" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "experiments" ADD COLUMN "tags" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "sim_day" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "tweak" text;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "predicted_rate_90d" real NOT NULL;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "predicted_low" real NOT NULL;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "predicted_high" real NOT NULL;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "checks" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "responded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspace_rules" ADD CONSTRAINT "workspace_rules_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workspace_rules_world_id_index" ON "workspace_rules" USING btree ("world_id");--> statement-breakpoint
-- Hand-added: give worlds seeded before this step the rules, tags and who-to-ask a
-- new world gets (lib/sim/scenario.ts). Modes are left as each visitor set them.
INSERT INTO "workspace_rules" ("world_id", "id", "text", "kind", "applies_to")
SELECT w.id, r.id, r.text, r.kind, r.applies_to::jsonb FROM "worlds" w CROSS JOIN (VALUES
  ('pricing-ask', 'Pricing and billing experiments always use Ask', 'force_ask', '["pricing"]'),
  ('no-dark-patterns', 'No dark patterns: never launch a change that wins by confusing or trapping customers', 'forbid', '[]')
) AS r(id, text, kind, applies_to)
ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "experiments" e SET "who_to_ask" = v.who, "tags" = v.tags::jsonb FROM (VALUES
  ('onboarding-checklist', 'Maya Chen (Activation PM)', '["onboarding"]'),
  ('annual-banner', 'Luis Ortega (Monetization PM)', '["pricing", "billing"]'),
  ('ai-summary', 'Priya Nair (AI features PM)', '["ai", "notes"]'),
  ('pricing-page', 'Luis Ortega (Monetization PM)', '["pricing", "billing"]'),
  ('search-index', 'Sam Okafor (Search tech lead)', '["search", "performance"]'),
  ('dark-mode', 'Maya Chen (Activation PM)', '["ui"]')
) AS v(id, who, tags) WHERE e.id = v.id;--> statement-breakpoint
UPDATE "experiments" e SET "mode" = 'ask' FROM (VALUES ('annual-banner'), ('pricing-page')) AS v(id) WHERE e.id = v.id AND e.mode = 'auto';
