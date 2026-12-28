"use server";

import { revalidatePath } from "next/cache";
import { billFor } from "@/lib/billing";
import { all, getSettings, one, run } from "@/lib/db";
import { checkPin, isPin, lockBrowser, savePin, unlockBrowser, unlockedFor } from "@/lib/owner";
import { isStaff, signInStaff } from "@/lib/staff";
import { CLOTHS, type Cloth, type Kind, type OpenSession, type Result } from "@/lib/types";

const CHANGED = "This table was changed on another screen. Check it and try again.";
const ok: Result = { ok: true };
const fail = (error: string): Result => ({ ok: false, error });
const isInt = (n: unknown, min: number, max: number): n is number =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
const isId = (n: unknown): n is number => isInt(n, 1, Number.MAX_SAFE_INTEGER);
const clean = (s: unknown, max: number) => String(s ?? "").trim().slice(0, max);

function done(changes: number, error = CHANGED): Result {
  revalidatePath("/", "layout");
  return changes > 0 ? ok : fail(error);
}

/** Refreshing sends a signed-out browser to the sign-in page. */
function signedOut(): Result {
  revalidatePath("/", "layout");
  return fail("You are signed out. Sign in again.");
}

export async function signIn(password: string): Promise<Result> {
  let result: Result;
  try {
    result = await signInStaff(password);
  } catch (e) {
    console.error("Sign-in could not use the database:", e);
    return fail("The app cannot reach its database. Check the Turso connection in Vercel, then redeploy.");
  }
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/** Every owner-only action calls this first. Hiding a page is not enough: actions can be called directly. */
async function ownerOnly(): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  if (await unlockedFor()) return ok;
  revalidatePath("/", "layout");
  return fail("Setup is locked. Enter the owner PIN first.");
}

// ---- Owner PIN ----

const BAD_PIN = "Use 4 to 8 digits for the PIN.";

export async function createPin(pin: string): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  if (!isPin(pin)) return fail(BAD_PIN);
  if (!(await savePin(pin, true))) return done(0, "An owner PIN already exists. Enter that one.");
  await unlockBrowser();
  return done(1);
}

export async function unlock(pin: string): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  const checked = await checkPin(pin);
  if (!checked.ok) return checked;
  await unlockBrowser();
  return done(1);
}

export async function lock(): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  await lockBrowser();
  return done(1);
}

export async function changePin(current: string, next: string): Promise<Result> {
  const allowed = await ownerOnly();
  if (!allowed.ok) return allowed;
  if (!isPin(next)) return fail(BAD_PIN);
  const checked = await checkPin(current);
  if (!checked.ok) return checked;
  await savePin(next, false);
  await unlockBrowser();
  return done(1);
}

// ---- Floor ----

export async function startTable(tableId: number, player: string, limitMin: number | null): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  if (!isId(tableId)) return fail(CHANGED);
  if (limitMin !== null && !isInt(limitMin, 1, 1440)) return fail("Choose a play time from the list.");
  try {
    const changes = await run(
      `INSERT INTO sessions (table_id, table_name, kind, player, rate, limit_min, started_at)
         SELECT t.id, t.name, t.kind, ?, y.rate, ?, ? FROM tables t JOIN table_types y ON y.kind = t.kind
         WHERE t.id = ? AND t.archived = 0`,
      clean(player, 40), limitMin, Date.now(), tableId,
    );
    return done(changes);
  } catch (e) {
    if (e instanceof Error && e.message.includes("UNIQUE")) {
      revalidatePath("/", "layout");
      return fail("This table is already in use.");
    }
    throw e;
  }
}

export async function pauseSession(id: number): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  if (!isId(id)) return fail(CHANGED);
  return done(
    await run("UPDATE sessions SET paused_at = ? WHERE id = ? AND status = 'open' AND paused_at IS NULL", Date.now(), id),
  );
}

export async function resumeSession(id: number): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  if (!isId(id)) return fail(CHANGED);
  return done(
    await run(`UPDATE sessions SET paused_ms = paused_ms + (? - paused_at), paused_at = NULL
         WHERE id = ? AND status = 'open' AND paused_at IS NOT NULL`, Date.now(), id),
  );
}

export async function addTime(id: number): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  if (!isId(id)) return fail(CHANGED);
  return done(
    await run("UPDATE sessions SET limit_min = limit_min + 30 WHERE id = ? AND status = 'open' AND limit_min IS NOT NULL", id),
  );
}

/**
 * Close a paused session. `shownAmount` guards against charging a figure staff did not see.
 * A discount above the limit needs the owner: an unlocked browser, or the PIN typed for this one bill.
 */
export async function settleSession(
  id: number,
  method: "cash" | "upi",
  discount: number,
  shownAmount: number,
  pin: string,
): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  if (!isId(id) || (method !== "cash" && method !== "upi")) return fail(CHANGED);
  const s = await one<OpenSession>(`SELECT id, rate, started_at AS startedAt, paused_at AS pausedAt, paused_ms AS pausedMs
       FROM sessions WHERE id = ? AND status = 'open' AND paused_at IS NOT NULL`, id);
  if (!s) return done(0);
  const now = Date.now();
  const { minMinutes, discountLimit } = await getSettings();
  const { minutes, amount } = billFor(s, s.rate, minMinutes, now);
  if (amount !== shownAmount) return done(0, "The bill has changed. Close it and open it again.");
  if (!isInt(discount, 0, amount)) return fail(`Enter a discount between ₹0 and ₹${amount}.`);
  if (discount > discountLimit && !(await unlockedFor())) {
    const checked = await checkPin(pin);
    if (!checked.ok) return done(0, checked.error);
  }
  return done(
    await run(`UPDATE sessions SET status = 'paid', ended_at = ?, minutes = ?, amount = ?, discount = ?, paid = ?, method = ?
         WHERE id = ? AND status = 'open' AND paused_at = ? AND paused_ms = ?`,
      now, minutes, amount, discount, amount - discount, method, id, s.pausedAt, s.pausedMs),
  );
}

/** Needs the owner: an unlocked browser, or the PIN typed for this one cancellation. */
export async function cancelSession(id: number, pin: string): Promise<Result> {
  if (!(await isStaff())) return signedOut();
  if (!isId(id)) return fail(CHANGED);
  const s = await one<OpenSession>(`SELECT rate, started_at AS startedAt, paused_at AS pausedAt, paused_ms AS pausedMs
       FROM sessions WHERE id = ? AND status = 'open'`, id);
  if (!s) return done(0);
  if (!(await unlockedFor())) {
    const checked = await checkPin(pin);
    if (!checked.ok) return checked;
  }
  const now = Date.now();
  const { minutes, amount } = billFor(s, s.rate, 0, now);
  return done(
    await run("UPDATE sessions SET status = 'void', ended_at = ?, minutes = ?, amount = ?, paid = 0 WHERE id = ? AND status = 'open'", now, minutes, amount, id),
  );
}

// ---- Setup ----

export async function saveRate(kind: Kind, rate: number): Promise<Result> {
  const allowed = await ownerOnly();
  if (!allowed.ok) return allowed;
  if (!isInt(rate, 1, 100_000)) return fail("Enter a rate in whole rupees, from 1 to 1,00,000.");
  return done(await run("UPDATE table_types SET rate = ? WHERE kind = ?", rate, String(kind)));
}

export async function addTable(kind: Kind): Promise<Result> {
  const allowed = await ownerOnly();
  if (!allowed.ok) return allowed;
  const type = await one<{ label: string }>("SELECT label FROM table_types WHERE kind = ?", String(kind));
  if (!type) return fail(CHANGED);
  const names = new Set(
    (await all<{ name: string }>("SELECT name FROM tables WHERE archived = 0")).map((t) =>
      t.name.toLowerCase(),
    ),
  );
  let n = 1;
  while (names.has(`${type.label} ${n}`.toLowerCase())) n++;
  return done(
    await run("INSERT INTO tables (kind, name, cloth) VALUES (?, ?, ?)", kind, `${type.label} ${n}`, kind === "snooker" ? "green" : "blue"),
  );
}

export async function saveTable(id: number, name: string, cloth: Cloth): Promise<Result> {
  const allowed = await ownerOnly();
  if (!allowed.ok) return allowed;
  const label = clean(name, 24);
  if (!isId(id) || !CLOTHS.includes(cloth)) return fail(CHANGED);
  if (!label) return fail("Give the table a name.");
  if (await one("SELECT 1 FROM tables WHERE archived = 0 AND id <> ? AND lower(name) = lower(?)", id, label))
    return fail(`Another table is already called ${label}.`);
  return done(
    await run("UPDATE tables SET name = ?, cloth = ? WHERE id = ? AND archived = 0", label, cloth, id),
  );
}

export async function removeTable(id: number): Promise<Result> {
  const allowed = await ownerOnly();
  if (!allowed.ok) return allowed;
  if (!isId(id)) return fail(CHANGED);
  return done(
    await run(`UPDATE tables SET archived = 1 WHERE id = ? AND archived = 0
         AND NOT EXISTS (SELECT 1 FROM sessions WHERE table_id = tables.id AND status = 'open')`, id),
    "This table is in use. Bill the players first, then remove it.",
  );
}

export async function saveSettings(
  hallName: string,
  minMinutes: number,
  dayStartHour: number,
  discountLimit: number,
): Promise<Result> {
  const allowed = await ownerOnly();
  if (!allowed.ok) return allowed;
  const name = clean(hallName, 40);
  if (!name) return fail("Enter the name of your hall.");
  if (!isInt(minMinutes, 0, 240)) return fail("Enter a minimum charge from 0 to 240 minutes.");
  if (!isInt(discountLimit, 0, 100_000)) return fail("Enter a discount limit from ₹0 to ₹1,00,000.");
  if (!isInt(dayStartHour, 0, 12)) return fail("Choose an hour from the list.");
  return done(
    await run("UPDATE settings SET hall_name = ?, min_minutes = ?, day_start_hour = ?, discount_limit = ?", name, minMinutes, dayStartHour, discountLimit),
  );
}
