-- Default app settings. `on conflict do nothing` keeps a value changed later (e.g. the kill switch).
INSERT INTO "app_settings" ("key", "value") VALUES ('agents_enabled', 'true'::jsonb) ON CONFLICT ("key") DO NOTHING;
