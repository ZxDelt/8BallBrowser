import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { one, run } from "./db";
import type { Result } from "./types";

// Online, the whole app sits behind one staff password, set as STAFF_PASSWORD on the host.
// On your own computer it is optional, because the app only answers there.
const COOKIE = "staff";
const STAY_MS = 30 * 86_400_000;
const MIN_LENGTH = 12;
const MAX_TRIES = 10;
const WAIT_MS = 15 * 60_000;

const password = () => process.env.STAFF_PASSWORD ?? "";
const isOpen = () => !process.env.VERCEL && !password();

/** False when the host has no password, or a short one. Then nobody gets in, instead of everybody. */
export const isConfigured = () => password().length >= MIN_LENGTH;

// Signed with the password itself, so changing it signs every device out.
const sign = (text: string) => createHmac("sha256", password()).update(text).digest();
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

export async function isStaff(): Promise<boolean> {
  if (isOpen()) return true;
  if (!isConfigured()) return false;
  const [expires = "", signature = ""] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  return Number(expires) > Date.now() && same(Buffer.from(signature, "hex"), sign(`until ${expires}`));
}

export async function requireStaff() {
  if (!(await isStaff())) redirect("/login");
}

export async function signInStaff(attempt: unknown): Promise<Result> {
  if (!isConfigured()) return { ok: false, error: "Sign-in is not set up yet." };
  const now = Date.now();
  const ip = ((await headers()).get("x-forwarded-for") ?? "local").split(",")[0].trim().slice(0, 64);
  const row = await one<{ tries: number }>(
    `INSERT INTO sign_in_tries VALUES (?, 1, ?) ON CONFLICT (ip) DO UPDATE SET
       tries = CASE WHEN until <= ? THEN 1 ELSE tries + 1 END,
       until = CASE WHEN until <= ? THEN excluded.until ELSE until END
     RETURNING tries`,
    ip, now + WAIT_MS, now, now,
  );
  if (row!.tries > MAX_TRIES) return { ok: false, error: "Too many tries. Wait 15 minutes, then try again." };
  if (!same(sign(`try ${String(attempt)}`), sign(`try ${password()}`))) return { ok: false, error: "Wrong password." };

  await run("DELETE FROM sign_in_tries WHERE ip = ? OR until <= ?", ip, now);
  const expires = now + STAY_MS;
  (await cookies()).set(COOKIE, `${expires}.${sign(`until ${expires}`).toString("hex")}`, {
    httpOnly: true,
    secure: Boolean(process.env.VERCEL),
    sameSite: "lax",
    path: "/",
    expires: new Date(expires),
  });
  return { ok: true };
}
