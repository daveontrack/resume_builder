// Applies db/schema.sql to the Supabase PostgreSQL database over its session-mode connection.
import { readFileSync } from "node:fs";
import pg from "pg";

if (!process.env.DIRECT_URL) throw new Error("Missing environment variable DIRECT_URL. Set it in .env.local.");
const client = new pg.Client(process.env.DIRECT_URL);
await client.connect();
await client.query(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
await client.end();
console.log("Schema applied.");
