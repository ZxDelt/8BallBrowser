// Pure billing rules. See DESIGN.md, section 4.

export type Clock = {
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
};

/** Time actually played: paused time never counts. */
export function playedMs(clock: Clock, now: number): number {
  const until = clock.pausedAt ?? now;
  return Math.max(0, until - clock.startedAt - clock.pausedMs);
}

/** A started minute counts as a full minute. */
export function playedMinutes(ms: number): number {
  return Math.max(1, Math.ceil(ms / 60_000));
}

/** Whole rupees for the minutes played, never less than the minimum charge. */
export function amountFor(minutes: number, ratePerHour: number, minMinutes: number): number {
  return Math.round((Math.max(minutes, minMinutes) * ratePerHour) / 60);
}

export function billFor(clock: Clock, ratePerHour: number, minMinutes: number, now: number) {
  const minutes = playedMinutes(playedMs(clock, now));
  return { minutes, amount: amountFor(minutes, ratePerHour, minMinutes) };
}

// Days follow Indian time wherever the server runs (Vercel's clock is UTC). India has no daylight saving.
const IST_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

/** The business day (YYYY-MM-DD) a moment belongs to. 1 am counts as the night before. */
export function businessDay(ts: number, dayStartHour: number): string {
  return dayKey(ts + IST_MS - dayStartHour * 3_600_000);
}

export function dayRange(day: string, dayStartHour: number): [number, number] {
  const start = midnightUtc(day) + dayStartHour * 3_600_000 - IST_MS;
  return [start, start + DAY_MS];
}

export function shiftDay(day: string, by: number): string {
  return dayKey(midnightUtc(day) + by * DAY_MS);
}

function midnightUtc(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
