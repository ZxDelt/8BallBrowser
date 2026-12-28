import assert from "node:assert/strict";
import { test } from "node:test";
import { amountFor, billFor, businessDay, dayRange, playedMs, shiftDay } from "./billing.ts";

const MIN = 60_000;

test("8-ball and snooker charge their own rate", () => {
  assert.equal(amountFor(60, 200, 0), 200);
  assert.equal(amountFor(60, 300, 0), 300);
  assert.equal(amountFor(37, 200, 0), 123); // 123.33
  assert.equal(amountFor(37, 300, 0), 185);
});

test("a started minute counts as a full minute", () => {
  const clock = { startedAt: 0, pausedAt: null, pausedMs: 0 };
  assert.deepEqual(billFor(clock, 300, 0, 10 * MIN), { minutes: 10, amount: 50 });
  assert.deepEqual(billFor(clock, 300, 0, 10 * MIN + 1), { minutes: 11, amount: 55 });
});

test("paused time is not charged", () => {
  const paused = { startedAt: 0, pausedAt: 30 * MIN, pausedMs: 0 };
  assert.equal(playedMs(paused, 500 * MIN), 30 * MIN);
  const resumed = { startedAt: 0, pausedAt: null, pausedMs: 15 * MIN };
  assert.equal(playedMs(resumed, 45 * MIN), 30 * MIN);
});

test("minimum charge applies only below the minimum", () => {
  assert.equal(amountFor(5, 200, 30), 100);
  assert.equal(amountFor(45, 200, 30), 150);
});

test("after midnight in India belongs to the night before, on a server in any time zone", () => {
  const at = (s: string) => new Date(`${s}+05:30`).getTime();
  assert.equal(businessDay(at("2026-01-01T01:00"), 5), "2025-12-31");
  assert.equal(businessDay(at("2026-01-01T04:59"), 5), "2025-12-31");
  assert.equal(businessDay(at("2026-01-01T05:00"), 5), "2026-01-01");
  assert.deepEqual(dayRange("2025-12-31", 5), [at("2025-12-31T05:00"), at("2026-01-01T05:00")]);
  assert.equal(shiftDay("2026-03-01", -1), "2026-02-28");
  assert.notEqual(shiftDay("2026-02-31", 0), "2026-02-31");
});
