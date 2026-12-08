import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// `pnpm db:migrate` targets the dev branch (`.env.development.local`); only
// `pnpm db:migrate:prod` (DB_ENV=production) reads the production URL in `.env.local`,
// so local work never touches production by accident.
const file = process.env.DB_ENV === "production" ? ".env.local" : ".env.development.local";
config({ path: file, quiet: true });

// Migrations use the direct (unpooled) connection when Neon provides one.
// `db:generate` works without a database.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "";

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: { url },
});
