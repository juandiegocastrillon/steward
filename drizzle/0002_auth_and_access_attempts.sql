CREATE TABLE "access_attempts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "access_attempts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"visitor_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "visitors" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();--> statement-breakpoint
ALTER TABLE "visitors" ADD COLUMN "auth_user_id" text;--> statement-breakpoint
ALTER TABLE "access_attempts" ADD CONSTRAINT "access_attempts_visitor_id_visitors_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_attempts_visitor_id_created_at_index" ON "access_attempts" USING btree ("visitor_id","created_at");--> statement-breakpoint
ALTER TABLE "visitors" ADD CONSTRAINT "visitors_authUserId_unique" UNIQUE("auth_user_id");