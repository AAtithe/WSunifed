// Applies db/schema.sql to WS_ONE_DATABASE_URL (never the shared DATABASE_URL). Every statement is idempotent, so running it
// twice changes nothing. Run by the deploy step or a person, never by the app.
import { readFileSync } from "node:fs";
import { Client } from "pg";

const url = process.env.WS_ONE_DATABASE_URL;
if (!url) { console.error("WS_ONE_DATABASE_URL is not set."); process.exit(1); }
const client = new Client({ connectionString: url });
await client.connect();
await client.query("select pg_advisory_lock(7101)");
try {
  await client.query(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  console.log("WS One schema is up to date.");
} finally {
  await client.query("select pg_advisory_unlock(7101)");
  await client.end();
}
