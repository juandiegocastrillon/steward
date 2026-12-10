ALTER TABLE "ground_truth" ADD COLUMN "outcome30d" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "measured_rate_30d" real;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "measured_rate_90d" real;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "within_interval" boolean;--> statement-breakpoint
-- Hand-added: give worlds seeded before this step the measured rates a new world
-- gets (lib/sim/scenario.ts), so Skip 90 days can fill measured rates there too.
UPDATE "ground_truth" g SET "outcome30d" = v.d30::jsonb, "outcome90d" = g.outcome90d || v.d90::jsonb FROM (VALUES
  ('onboarding-checklist', '{"control": 0.3, "treatment": 0.312}', '{"control": 0.3, "treatment": 0.311}'),
  ('annual-banner', '{"control": 0.08, "treatment": 0.081}', '{"control": 0.08, "treatment": 0.08}'),
  ('ai-summary', '{"control": 0.25, "treatment": 0.25, "segmentLaunch": 0.2558}', '{"control": 0.25, "treatment": 0.25, "segmentLaunch": 0.2556}'),
  ('pricing-page', '{"control": 0.06, "treatment": 0.064}', '{"control": 0.06, "treatment": 0.059}'),
  ('search-index', '{"control": 0.55, "treatment": 0.549}', '{"control": 0.55, "treatment": 0.55}'),
  ('dark-mode', '{"control": 0.4, "treatment": 0.401}', '{"control": 0.4, "treatment": 0.4}')
) AS v(id, d30, d90) WHERE g.experiment_id = v.id;
