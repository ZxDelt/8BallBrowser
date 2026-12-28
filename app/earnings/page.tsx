import type { Metadata } from "next";
import Link from "next/link";
import { PinGate } from "@/components/pin";
import { businessDay, shiftDay } from "@/lib/billing";
import { getSettings, sessionsOn, takenOn } from "@/lib/db";
import { duration, inr } from "@/lib/format";
import { hasPin, unlockedFor } from "@/lib/owner";
import { requireStaff } from "@/lib/staff";

export const metadata: Metadata = { title: "Earnings" };

const dateOf = (day: string) => new Date(`${day}T12:00:00`);
const time = (ts: number) =>
  new Date(ts).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

export default async function EarningsPage({ searchParams }: { searchParams: Promise<{ day?: string | string[] }> }) {
  await requireStaff();
  if (!(await unlockedFor())) return <PinGate page="Earnings" exists={await hasPin()} />;
  const { dayStartHour } = await getSettings();
  const today = businessDay(Date.now(), dayStartHour);
  const asked = (await searchParams).day;
  const valid = typeof asked === "string" && /^\d{4}-\d{2}-\d{2}$/.test(asked) && shiftDay(asked, 0) === asked;
  const day = valid && asked < today ? asked : today;

  // The seven days that end today, or that end on an older chosen day.
  const end = day < shiftDay(today, -6) ? day : today;
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(end, i - 6));
  const [sessions, totals] = await Promise.all([
    sessionsOn(day, dayStartHour),
    Promise.all(days.map((d) => takenOn(d, dayStartHour))),
  ]);
  const week = days.map((d, i) => ({ day: d, total: totals[i] }));
  const max = Math.max(...week.map((d) => d.total), 1);

  const paid = sessions.filter((s) => s.status === "paid");
  const sum = (list: typeof paid) => list.reduce((n, s) => n + s.paid, 0);
  const minutes = paid.reduce((n, s) => n + s.minutes, 0);
  const heading =
    day === today ? "Today" : dateOf(day).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="page">
      <div className="earn-head">
        <div>
          <h1>{heading}</h1>
          <p className="hero-number">{inr(sum(paid))}</p>
          <dl className="split">
            <div><dt>Cash</dt><dd>{inr(sum(paid.filter((s) => s.method === "cash")))}</dd></div>
            <div><dt>UPI</dt><dd>{inr(sum(paid.filter((s) => s.method === "upi")))}</dd></div>
            <div><dt>8-ball</dt><dd>{inr(sum(paid.filter((s) => s.kind === "pool")))}</dd></div>
            <div><dt>Snooker</dt><dd>{inr(sum(paid.filter((s) => s.kind === "snooker")))}</dd></div>
            <div><dt>Time played</dt><dd>{duration(minutes)}</dd></div>
          </dl>
        </div>
        <nav className="week" aria-label="Choose a day">
          <Link className="week-step" href={`/earnings?day=${shiftDay(week[0].day, -1)}`}>Earlier</Link>
          <ol>
            {week.map((d) => (
              <li key={d.day}>
                <Link
                  href={d.day === today ? "/earnings" : `/earnings?day=${d.day}`}
                  aria-current={d.day === day ? "date" : undefined}
                  aria-label={`${dateOf(d.day).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}, ${inr(d.total)}`}
                >
                  <span className="bar-area">
                    <span className="bar-value">{inr(d.total)}</span>
                    <span className="bar" style={{ height: `${(d.total / max) * 100}%` }} />
                  </span>
                  <span className="bar-day">{dateOf(d.day).toLocaleDateString("en-IN", { weekday: "short" })}</span>
                  <span className="bar-date">{dateOf(d.day).getDate()}</span>
                </Link>
              </li>
            ))}
          </ol>
          {end < today && <Link className="week-step" href="/earnings">Today</Link>}
        </nav>
      </div>

      <section className="sheet">
        <h2>Sessions</h2>
        {sessions.length === 0 ? (
          <p className="muted">
            {day === today ? "Nothing billed yet today. Sessions appear here once they are paid." : "Nothing was billed on this day."}
          </p>
        ) : (
          <div className="scroll" tabIndex={0} role="region" aria-label="Sessions">
            <table>
              <thead>
                <tr><th>Table</th><th>Player</th><th>From</th><th>Billed at</th><th className="num">Played</th><th className="num">Rate</th><th className="num">Discount</th><th>Paid by</th><th className="num">Paid</th></tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id} className={s.status === "void" ? "void" : undefined}>
                    <td>{s.tableName}</td>
                    <td>{s.player || "Walk-in"}</td>
                    <td>{time(s.startedAt)}</td>
                    <td>{time(s.endedAt)}</td>
                    <td className="num">{duration(s.minutes)}</td>
                    <td className="num">{inr(s.rate)}</td>
                    <td className="num">{s.discount ? inr(s.discount) : "–"}</td>
                    <td>{s.status === "void" ? "Cancelled" : s.method === "upi" ? "UPI" : "Cash"}</td>
                    <td className="num"><b>{inr(s.paid)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
