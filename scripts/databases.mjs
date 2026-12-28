import { existsSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";

export function localDb() {
  const file = path.resolve(process.env.HALL_DATA_DIR ?? "data", "hall.db");
  if (!existsSync(file)) stop(`No database at ${file}. Run this from the project folder.`);
  return createClient({ url: `file:${file.replaceAll("\\", "/")}` });
}

export function liveDb() {
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
  if (!url) stop("TURSO_DATABASE_URL is missing from .env.vercel. See DEPLOY.md.");
  return createClient({ url, authToken });
}

export function stop(message) {
  console.error(message);
  process.exit(1);
}
