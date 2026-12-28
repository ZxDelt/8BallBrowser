// Copies this computer's tables, sessions, settings and PIN to the live app.
// Runs only while the live app has no sessions, so it can never overwrite real bills.
import { SCHEMA } from "../lib/schema.ts";
import { liveDb, localDb, stop } from "./databases.mjs";

const local = localDb();
const live = liveDb();
await live.batch(SCHEMA, "write");

const guard = "NOT EXISTS (SELECT 1 FROM sessions)";
const count = async (db) => Number((await db.execute("SELECT COUNT(*) FROM sessions")).rows[0][0]);
if (await count(live)) stop("Nothing copied: the live app already has sessions.");

const TABLES = ["table_types", "tables", "settings", "owner", "sessions"];
const steps = ["owner_unlocks", "tables", "table_types", "settings", "owner"].map((t) => `DELETE FROM ${t} WHERE ${guard}`);
for (const table of TABLES) {
  const { columns, rows } = await local.execute(`SELECT * FROM ${table}`);
  for (const row of rows)
    steps.push({
      sql: `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
      args: columns.map((_, i) => row[i]),
    });
}
await live.batch(steps, "write");
console.log(`Copied. The live app now has ${await count(live)} sessions, matching ${await count(local)} here.`);
