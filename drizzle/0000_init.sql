CREATE TABLE "agent_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"agent" text NOT NULL,
	"model" text NOT NULL,
	"experiment_id" text,
	"status" text DEFAULT 'running' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"cost_usd" numeric(12, 6) DEFAULT '0' NOT NULL,
	"transcript" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alerts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "alerts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"world_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"experiment_id" text NOT NULL,
	"severity" text NOT NULL,
	"metric" text NOT NULL,
	"summary" text NOT NULL,
	"acknowledged" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_metrics" (
	"world_id" uuid NOT NULL,
	"experiment_id" text NOT NULL,
	"date" date NOT NULL,
	"arm" text NOT NULL,
	"segment" text NOT NULL,
	"users" integer NOT NULL,
	"conversions" integer NOT NULL,
	"revenue" numeric(12, 2) DEFAULT '0' NOT NULL,
	"latency_p_95" real,
	CONSTRAINT "daily_metrics_world_id_experiment_id_date_arm_segment_pk" PRIMARY KEY("world_id","experiment_id","date","arm","segment")
);
--> statement-breakpoint
CREATE TABLE "experiments" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"hypothesis" text NOT NULL,
	"primary_metric" text NOT NULL,
	"guardrails" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"flag_key" text NOT NULL,
	"mode" text DEFAULT 'ask' NOT NULL,
	"auto_permissions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"auto_confidence_threshold" real DEFAULT 0.8 NOT NULL,
	"context_for_claude" text DEFAULT '' NOT NULL,
	"status" text NOT NULL,
	"start_date" date NOT NULL,
	"decision_date" date NOT NULL,
	CONSTRAINT "experiments_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "flags" (
	"world_id" uuid NOT NULL,
	"key" text NOT NULL,
	"rollout_pct" integer DEFAULT 0 NOT NULL,
	"variants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_by" text DEFAULT 'seed' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "flags_world_id_key_pk" PRIMARY KEY("world_id","key")
);
--> statement-breakpoint
CREATE TABLE "ground_truth" (
	"world_id" uuid NOT NULL,
	"experiment_id" text NOT NULL,
	"true_effect" jsonb NOT NULL,
	"outcome90d" jsonb NOT NULL,
	"correct_call" text NOT NULL,
	CONSTRAINT "ground_truth_world_id_experiment_id_pk" PRIMARY KEY("world_id","experiment_id")
);
--> statement-breakpoint
CREATE TABLE "recommendations" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "recommendations_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"world_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"experiment_id" text NOT NULL,
	"decision" text NOT NULL,
	"segment" text,
	"confidence" real NOT NULL,
	"rationale" text NOT NULL,
	"evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"risks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"what_would_change_my_mind" text DEFAULT '' NOT NULL,
	"user_response" text DEFAULT 'pending' NOT NULL,
	"override_reason" text,
	"acted" boolean DEFAULT false NOT NULL,
	"score" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scenario_events" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "scenario_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"world_id" uuid NOT NULL,
	"day_offset" integer NOT NULL,
	"kind" text NOT NULL,
	"experiment_id" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"applied" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "spend_ledger" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "spend_ledger_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"visitor_id" uuid NOT NULL,
	"run_id" uuid,
	"cost_usd" numeric(12, 6) NOT NULL,
	"settled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "tickets_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"world_id" uuid NOT NULL,
	"date" date NOT NULL,
	"experiment_id" text,
	"category" text NOT NULL,
	"count" integer NOT NULL,
	"sample_text" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visitors" (
	"id" uuid PRIMARY KEY NOT NULL,
	"has_access" boolean DEFAULT false NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "worlds" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sim_date" date NOT NULL,
	"seed_version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_metrics" ADD CONSTRAINT "daily_metrics_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experiments" ADD CONSTRAINT "experiments_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flags" ADD CONSTRAINT "flags_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ground_truth" ADD CONSTRAINT "ground_truth_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenario_events" ADD CONSTRAINT "scenario_events_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spend_ledger" ADD CONSTRAINT "spend_ledger_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_world_id_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."worlds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worlds" ADD CONSTRAINT "worlds_id_visitors_id_fk" FOREIGN KEY ("id") REFERENCES "public"."visitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_runs_visitor_id_started_at_index" ON "agent_runs" USING btree ("visitor_id","started_at");--> statement-breakpoint
CREATE INDEX "agent_runs_started_at_index" ON "agent_runs" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "alerts_world_id_index" ON "alerts" USING btree ("world_id");--> statement-breakpoint
CREATE INDEX "daily_metrics_world_id_index" ON "daily_metrics" USING btree ("world_id");--> statement-breakpoint
CREATE INDEX "experiments_world_id_index" ON "experiments" USING btree ("world_id");--> statement-breakpoint
CREATE INDEX "flags_world_id_index" ON "flags" USING btree ("world_id");--> statement-breakpoint
CREATE INDEX "ground_truth_world_id_index" ON "ground_truth" USING btree ("world_id");--> statement-breakpoint
CREATE INDEX "recommendations_world_id_index" ON "recommendations" USING btree ("world_id");--> statement-breakpoint
CREATE INDEX "scenario_events_world_id_index" ON "scenario_events" USING btree ("world_id");--> statement-breakpoint
CREATE INDEX "spend_ledger_visitor_id_created_at_index" ON "spend_ledger" USING btree ("visitor_id","created_at");--> statement-breakpoint
CREATE INDEX "spend_ledger_created_at_index" ON "spend_ledger" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "tickets_world_id_index" ON "tickets" USING btree ("world_id");