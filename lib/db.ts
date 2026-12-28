import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { cache } from "react";
import { dayRange } from "./billing";
import { SCHEMA, SEED } from "./schema";
import type { ClosedSession, HallTable, Settings, TableType } from "./types";

type Value = string | number | null;
type Row = Record<string, Value>;
type Store = {
  execute(sql: string, args?: Value[]): Promise<{ rows: Row[]; changes: number }>;
  /** All or nothing. */
  batch(statements: string[]): Promise<void>;
};

const globalForDb = globalThis as unknown as { hallStore?: Promise<Store> };

function db(): Promise<Store> {
  // Forget a failed connection, so the next request tries again.
  return (globalForDb.hallStore ??= open().catch((e) => {
    globalForDb.hallStore = undefined;
    throw e;
  }));
}

async function open(): Promise<Store> {
  const store = await connect();
  try {
    // The usual case, so a cold start costs one small query.
    if ((await store.execute("SELECT discount_limit FROM settings")).rows.length) return store;
  } catch {
    // The tables are missing or from an older version.
  }
  await store.batch(SCHEMA);
  const { rows } = await store.execute("SELECT name FROM pragma_table_info('settings')");
  if (!rows.some((c) => c.name === "discount_limit"))
    await store.execute("ALTER TABLE settings ADD COLUMN discount_limit INTEGER NOT NULL DEFAULT 20");
  await store.batch(SEED);
  return store;
}

/** False on Vercel until a Turso database is connected to the project. */
export const hasDatabase = () =>
  !process.env.VERCEL || Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);

function connect(): Promise<Store> {
  const url = process.env.TURSO_DATABASE_URL;
  if (url) return hosted(url);
  // Vercel throws local files away, so saving bills to one would lose them.
  if (process.env.VERCEL) throw new Error("TURSO_DATABASE_URL is not set. Connect a Turso database to this project.");
  return local();
}

/** On Vercel: a Turso database, reached over HTTP. */
async function hosted(url: string): Promise<Store> {
  const { createClient } = await import("@libsql/client/web");
  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  return {
    async execute(sql, args = []) {
      const { columns, rows, rowsAffected } = await client.execute({ sql, args });
      // Plain objects, because React cannot pass database rows to client components.
      return {
        rows: rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])) as Row),
        changes: rowsAffected,
      };
    },
    async batch(statements) {
      await client.batch(statements, "write");
    },
  };
}

/** On your own computer: a file, through Node's built-in SQLite. */
async function local(): Promise<Store> {
  const { DatabaseSync } = await import("node:sqlite");
  const dir = path.resolve(/* turbopackIgnore: true */ process.env.HALL_DATA_DIR ?? "data");
  mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  const file = new DatabaseSync(path.join(/* turbopackIgnore: true */ dir, "hall.db"));
  file.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  return {
    async execute(sql, args = []) {
      const statement = file.prepare(sql);
      if (statement.columns().length)
        return { rows: statement.all(...args).map((row) => ({ ...row }) as Row), changes: 0 };
      return { rows: [], changes: Number(statement.run(...args).changes) };
    },
    async batch(statements) {
      file.exec("BEGIN IMMEDIATE");
      try {
        for (const sql of statements) file.exec(sql);
        file.exec("COMMIT");
      } catch (e) {
        file.exec("ROLLBACK");
        throw e;
      }
    },
  };
}

export async function all<T>(sql: string, ...args: Value[]): Promise<T[]> {
  return (await (await db()).execute(sql, args)).rows as T[];
}

export async function one<T>(sql: string, ...args: Value[]): Promise<T | undefined> {
  return (await all<T>(sql, ...args))[0];
}

/** Runs a change and returns how many rows it touched. */
export async function run(sql: string, ...args: Value[]): Promise<number> {
  return (await (await db()).execute(sql, args)).changes;
}

export const getSettings = cache(async (): Promise<Settings> => {
  const row = await one<Settings>(
    "SELECT hall_name AS hallName, min_minutes AS minMinutes, day_start_hour AS dayStartHour, discount_limit AS discountLimit FROM settings",
  );
  return row!;
});

export function getTypes(): Promise<TableType[]> {
  return all("SELECT kind, label, rate FROM table_types ORDER BY sort");
}

export async function getTables(): Promise<HallTable[]> {
  const rows = await all<Record<string, never>>(
      `SELECT t.id, t.kind, t.name, t.cloth, s.id AS sid, s.player, s.rate, s.limit_min,
              s.started_at, s.paused_at, s.paused_ms
       FROM tables t LEFT JOIN sessions s ON s.table_id = t.id AND s.status = 'open'
       WHERE t.archived = 0 ORDER BY t.id`,
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    cloth: r.cloth,
    session:
      r.sid === null
        ? null
        : {
            id: r.sid,
            player: r.player,
            rate: r.rate,
            limitMin: r.limit_min,
            startedAt: r.started_at,
            pausedAt: r.paused_at,
            pausedMs: r.paused_ms,
          },
  }));
}

export async function takenOn(day: string, dayStartHour: number): Promise<number> {
  const row = await one<{ total: number }>(
      "SELECT COALESCE(SUM(paid), 0) AS total FROM sessions WHERE status = 'paid' AND ended_at >= ? AND ended_at < ?",
    ...dayRange(day, dayStartHour),
  );
  return row!.total;
}

export function sessionsOn(day: string, dayStartHour: number): Promise<ClosedSession[]> {
  return all(
        `SELECT id, table_name AS tableName, kind, player, rate, started_at AS startedAt,
                ended_at AS endedAt, minutes, discount, paid, method, status
         FROM sessions WHERE status <> 'open' AND ended_at >= ? AND ended_at < ?
         ORDER BY ended_at DESC`,
    ...dayRange(day, dayStartHour),
  );
}
