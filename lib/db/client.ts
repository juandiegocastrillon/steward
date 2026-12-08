import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

// Neon's WebSocket driver (not the HTTP one), because later steps need real
// transactions with row locks. One pool per Node.js function instance; Vercel
// functions run on the Node.js runtime, where a module-level pool is fine.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export const db = drizzle({ client: pool, schema, casing: "snake_case" });
