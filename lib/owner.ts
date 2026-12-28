import "server-only";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { one, run } from "./db";
import type { Result } from "./types";

const COOKIE = "owner";
const UNLOCK_MS = 15 * 60_000;
const MAX_WRONG = 5;
const WAIT_MS = 5 * 60_000;

type Row = { salt: string; hash: string; wrong: number; locked_until: number };

const getRow = () => one<Row>("SELECT salt, hash, wrong, locked_until FROM owner WHERE id = 1");
const hashPin = (pin: string, salt: string) => scryptSync(pin, salt, 32).toString("hex");
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const hasPin = async () => (await getRow()) !== undefined;
export const isPin = (pin: unknown): pin is string => typeof pin === "string" && /^\d{4,8}$/.test(pin);

/** Checks a PIN. Five wrong tries in a row block every try for five minutes, even after a restart. */
export async function checkPin(pin: unknown): Promise<Result> {
  const row = await getRow();
  if (!row) return { ok: false, error: "There is no owner PIN yet. Create one in Setup." };
  const now = Date.now();
  if (row.locked_until > now) {
    const min = Math.ceil((row.locked_until - now) / 60_000);
    return { ok: false, error: `Too many wrong tries. Try again in ${min} min.` };
  }
  // A missing or half-typed PIN is not a guess, so it does not use up a try.
  if (!isPin(pin)) return { ok: false, error: "Enter the owner PIN, 4 to 8 digits." };
  // Count the try before checking it, so many guesses sent at once cannot slip past the limit.
  const claimed = await one<{ wrong: number }>(
    `UPDATE owner SET wrong = CASE WHEN wrong >= ? THEN 1 ELSE wrong + 1 END,
       locked_until = CASE WHEN wrong = ? THEN ? ELSE 0 END
     WHERE id = 1 AND locked_until <= ? RETURNING wrong`,
    MAX_WRONG, MAX_WRONG - 1, now + WAIT_MS, now,
  );
  if (!claimed) return { ok: false, error: "Too many wrong tries. Try again in 5 min." };
  if (timingSafeEqual(Buffer.from(hashPin(pin, row.salt)), Buffer.from(row.hash))) {
    await run("UPDATE owner SET wrong = 0, locked_until = 0 WHERE id = 1");
    return { ok: true };
  }
  const left = MAX_WRONG - claimed.wrong;
  if (left <= 0) return { ok: false, error: "Too many wrong tries. Try again in 5 min." };
  return { ok: false, error: `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.` };
}

/** Saves the PIN and locks every screen. With `first`, does nothing if a PIN already exists. */
export async function savePin(pin: string, first: boolean): Promise<boolean> {
  const salt = randomBytes(16).toString("hex");
  const changes = await run(
      `INSERT INTO owner (id, salt, hash) VALUES (1, ?, ?) ON CONFLICT (id) DO
       ${first ? "NOTHING" : "UPDATE SET salt = excluded.salt, hash = excluded.hash, wrong = 0, locked_until = 0"}`,
    salt,
    hashPin(pin, salt),
  );
  if (!changes) return false;
  await run("DELETE FROM owner_unlocks");
  return true;
}

/** Unlocks this browser for 15 minutes. */
export async function unlockBrowser() {
  const token = randomBytes(32).toString("hex");
  const expires = Date.now() + UNLOCK_MS;
  await run("DELETE FROM owner_unlocks WHERE expires_at <= ?", Date.now());
  await run("INSERT INTO owner_unlocks VALUES (?, ?)", hashToken(token), expires);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: Boolean(process.env.VERCEL),
    sameSite: "strict",
    path: "/",
    expires: new Date(expires),
  });
}

export async function lockBrowser() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await run("DELETE FROM owner_unlocks WHERE token = ?", hashToken(token));
  jar.delete(COOKIE);
}

/** Milliseconds this browser stays unlocked, or 0 if it is locked. */
export async function unlockedFor(): Promise<number> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return 0;
  const row = await one<{ expires_at: number }>(
    "SELECT expires_at FROM owner_unlocks WHERE token = ?",
    hashToken(token),
  );
  return row ? Math.max(0, row.expires_at - Date.now()) : 0;
}
