"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { addTime, cancelSession, pauseSession, resumeSession, settleSession, startTable } from "@/app/actions";
import { amountFor, billFor, playedMs } from "@/lib/billing";
import { clockText, duration, inr } from "@/lib/format";
import type { HallTable, OpenSession, Result, TableType } from "@/lib/types";
import { Modal } from "./modal";
import { PinInput } from "./pin";
import { TableTop } from "./table-top";

type Props = {
  hallName: string;
  types: TableType[];
  tables: HallTable[];
  minMinutes: number;
  discountLimit: number;
  unlocked: boolean;
  /** Null while locked: earnings are for the owner only. */
  takenToday: number | null;
  serverNow: number;
};

/** The server's clock, ticking once a second. */
function useNow(serverNow: number) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const offset = serverNow - Date.now();
    const tick = () => setNow(Date.now() + offset);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [serverNow]);
  return now;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function Floor({ hallName, types, tables, minMinutes, discountLimit, unlocked, takenToday, serverNow }: Props) {
  const router = useRouter();
  const now = useNow(serverNow);
  const [busy, startTransition] = useTransition();
  const [startId, setStartId] = useState<number | null>(null);
  const [bill, setBill] = useState<{ sessionId: number; resumeOnClose: boolean } | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null);

  // Keep other open screens in step.
  useEffect(() => {
    // Only while visible: a forgotten tab should not keep the server busy.
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    const id = setInterval(refresh, 20_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(id);
  }, [notice]);

  function run(action: () => Promise<Result>, onDone?: () => void) {
    startTransition(async () => {
      let result: Result;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: "Could not reach the app. Check that it is still running, then try again." };
      }
      if (result.ok) {
        setNotice(null);
        onDone?.();
      } else setNotice({ text: result.error, bad: true });
    });
  }

  const inUse = tables.filter((t) => t.session);
  const running = inUse.reduce((sum, t) => sum + billFor(t.session!, t.session!.rate, minMinutes, now).amount, 0);
  const timeUp = inUse.filter((t) => isTimeUp(t.session!, now)).map((t) => t.name);
  const timeUpNames = timeUp.join(", ");

  // Show finished tables in the browser tab, for when the app is behind another window.
  // Runs every tick because Next.js resets the title when it refreshes the page.
  useEffect(() => {
    const title = timeUpNames ? `Time up: ${timeUpNames}` : hallName;
    if (document.title !== title) document.title = title;
  }, [timeUpNames, hallName, now]);

  const startTarget = tables.find((t) => t.id === startId && !t.session);
  const billTarget = tables.find((t) => t.session && t.session.id === bill?.sessionId && t.session.pausedAt !== null);
  const error = notice?.bad ? notice.text : null;

  const closeBill = () => {
    if (!bill) return;
    const { sessionId, resumeOnClose } = bill;
    setBill(null);
    setNotice(null);
    if (resumeOnClose) run(() => resumeSession(sessionId));
  };

  return (
    <>
      <h1 className="sr-only">Floor</h1>
      <dl className="summary">
        <div><dt>Tables in use</dt><dd>{inUse.length} of {tables.length}</dd></div>
        <div><dt>Running now</dt><dd>{inr(running)}</dd></div>
        {takenToday !== null && <div><dt>Taken today</dt><dd>{inr(takenToday)}</dd></div>}
      </dl>

      {types.map((type) => {
        const group = tables.filter((t) => t.kind === type.kind);
        const free = group.filter((t) => !t.session).length;
        return (
          <section key={type.kind} className="group" aria-labelledby={`g-${type.kind}`}>
            <header>
              <h2 id={`g-${type.kind}`}>{type.label}</h2>
              <p>{inr(type.rate)} an hour</p>
              {group.length > 0 && <p>{free ? `${free} free` : "All in use"}</p>}
            </header>
            {group.length ? (
              <ul className="floor">
                {group.map((t) => (
                  <TableCard
                    key={t.id}
                    table={t}
                    now={now}
                    minMinutes={minMinutes}
                    busy={busy}
                    onStart={() => { setNotice(null); setStartId(t.id); }}
                    onPause={() => run(() => pauseSession(t.session!.id))}
                    onResume={() => run(() => resumeSession(t.session!.id))}
                    onAddTime={() => run(() => addTime(t.session!.id))}
                    onBill={() => {
                      const { id, pausedAt } = t.session!;
                      if (pausedAt !== null) {
                        setNotice(null);
                        setBill({ sessionId: id, resumeOnClose: false });
                      } else run(() => pauseSession(id), () => setBill({ sessionId: id, resumeOnClose: true }));
                    }}
                  />
                ))}
              </ul>
            ) : (
              <p className="empty">No {type.label.toLowerCase()} tables yet. <Link href="/setup">Add one in Setup</Link></p>
            )}
          </section>
        );
      })}

      {startTarget && (
        <StartDialog
          key={startTarget.id}
          table={startTarget}
          rate={types.find((y) => y.kind === startTarget.kind)!.rate}
          minMinutes={minMinutes}
          busy={busy}
          error={error}
          onClose={() => { setStartId(null); setNotice(null); }}
          onStart={(player, limit) => run(() => startTable(startTarget.id, player, limit), () => setStartId(null))}
        />
      )}

      {billTarget && (
        <BillDialog
          key={billTarget.session!.id}
          table={billTarget}
          session={billTarget.session!}
          minMinutes={minMinutes}
          willResume={bill!.resumeOnClose}
          unlocked={unlocked}
          discountLimit={discountLimit}
          busy={busy}
          error={error}
          onClose={closeBill}
          onSettle={(method, discount, amount, pin) =>
            run(() => settleSession(billTarget.session!.id, method, discount, amount, pin), () => {
              setBill(null);
              setNotice({
                text: `${inr(amount - discount)} paid by ${method === "cash" ? "cash" : "UPI"}. ${billTarget.name} is free.`,
                bad: false,
              });
            })
          }
          onClearError={() => setNotice(null)}
          onCancelSession={(pin) =>
            run(() => cancelSession(billTarget.session!.id, pin), () => {
              setBill(null);
              setNotice({ text: `Session cancelled. ${billTarget.name} is free.`, bad: false });
            })
          }
        />
      )}

      <div className="toast-slot" role="status">
        {notice && !startTarget && !billTarget && (
          <p className={notice.bad ? "toast bad" : "toast"}>{notice.text}</p>
        )}
      </div>
    </>
  );
}

function isTimeUp(s: OpenSession, now: number) {
  return s.limitMin !== null && playedMs(s, now) >= s.limitMin * 60_000;
}

function statusOf(s: OpenSession, now: number): { tone: "play" | "pause" | "up"; text: string } {
  const played = playedMs(s, now) / 60_000;
  if (isTimeUp(s, now)) {
    const over = Math.floor(played - s.limitMin!);
    return { tone: "up", text: over ? `Time up, ${duration(over)} over` : "Time up" };
  }
  if (s.pausedAt !== null) return { tone: "pause", text: "Paused" };
  if (s.limitMin === null) return { tone: "play", text: "Playing, open time" };
  return { tone: "play", text: `${duration(Math.ceil(s.limitMin - played))} left of ${duration(s.limitMin)}` };
}

function TableCard(props: {
  table: HallTable;
  now: number;
  minMinutes: number;
  busy: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onAddTime: () => void;
  onBill: () => void;
}) {
  const { table, now, minMinutes, busy } = props;
  const s = table.session;

  if (!s)
    return (
      <li className="card">
        <TableTop kind={table.kind} cloth={table.cloth} play={null} />
        <div className="card-info"><h3>{table.name}</h3><p className="status free">Free</p></div>
        <div className="card-actions">
          <button className="btn main" disabled={busy} onClick={props.onStart} aria-label={`Start ${table.name}`}>Start</button>
        </div>
      </li>
    );

  const ms = playedMs(s, now);
  const { amount } = billFor(s, s.rate, minMinutes, now);
  const status = statusOf(s, now);
  const minutes = ms / 60_000;
  return (
    <li className="card">
      <TableTop
        kind={table.kind}
        cloth={table.cloth}
        play={{
          name: s.player || "Walk-in",
          clock: clockText(ms),
          amount: inr(amount),
          paused: s.pausedAt !== null,
          progress: s.limitMin ? minutes / s.limitMin : (minutes % 60) / 60,
        }}
      />
      <p className="sr-only">
        {s.player || "Walk-in"}, played {duration(Math.floor(minutes))}, {inr(amount)} so far
      </p>
      <div className="card-info"><h3>{table.name}</h3><p className={`status ${status.tone}`}>{status.text}</p></div>
      <div className="card-actions">
        <button className="btn main" disabled={busy} onClick={props.onBill} aria-label={`End and bill ${table.name}`}>End and bill</button>
        {s.pausedAt === null ? (
          <button className="btn" disabled={busy} onClick={props.onPause} aria-label={`Pause ${table.name}`}>Pause</button>
        ) : (
          <button className="btn" disabled={busy} onClick={props.onResume} aria-label={`Resume ${table.name}`}>Resume</button>
        )}
        {status.tone === "up" && (
          <button className="btn" disabled={busy} onClick={props.onAddTime} aria-label={`Add 30 minutes to ${table.name}`}>+30 min</button>
        )}
      </div>
    </li>
  );
}

const TIMES: (number | null)[] = [null, 30, 60, 120];

function StartDialog(props: {
  table: HallTable;
  rate: number;
  minMinutes: number;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onStart: (player: string, limitMin: number | null) => void;
}) {
  const { table, rate, minMinutes, busy } = props;
  const [player, setPlayer] = useState("");
  const [limit, setLimit] = useState<number | null>(null);
  return (
    <Modal label={`Start ${table.name}`} onClose={props.onClose}>
      <form onSubmit={(e) => { e.preventDefault(); props.onStart(player, limit); }}>
        <h2>Start {table.name}</h2>
        <p className="muted">
          {inr(rate)} an hour, charged by the minute{minMinutes > 0 && `. Minimum ${duration(minMinutes)}`}
        </p>
        <label className="field">
          <span>Player name (optional)</span>
          <input value={player} maxLength={40} autoComplete="off" onChange={(e) => setPlayer(e.target.value)} />
        </label>
        <fieldset className="times">
          <legend>Play time</legend>
          {TIMES.map((t) => (
            <label key={t ?? 0}>
              <input type="radio" name="time" checked={limit === t} onChange={() => setLimit(t)} />
              <span><b>{t ? duration(t) : "Open"}</b><small>{t ? inr(amountFor(t, rate, minMinutes)) : "No limit"}</small></span>
            </label>
          ))}
        </fieldset>
        <p className="muted">
          {limit ? "You will be told when time is up. Players pay only for the time they use." : "The clock runs until you end it."}
        </p>
        {props.error && <p className="error" role="alert">{props.error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={props.onClose}>Close</button>
          <button className="btn main" disabled={busy}>Start table</button>
        </div>
      </form>
    </Modal>
  );
}

function BillDialog(props: {
  table: HallTable;
  session: OpenSession;
  minMinutes: number;
  willResume: boolean;
  unlocked: boolean;
  discountLimit: number;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSettle: (method: "cash" | "upi", discount: number, amount: number, pin: string) => void;
  onClearError: () => void;
  onCancelSession: (pin: string) => void;
}) {
  const { table, session, minMinutes, busy } = props;
  const [discountText, setDiscountText] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pin, setPin] = useState("");
  const { minutes, amount } = billFor(session, session.rate, minMinutes, session.pausedAt!);
  const discount = discountText === "" ? 0 : Number(discountText);
  const valid = Number.isInteger(discount) && discount >= 0 && discount <= amount;
  const needsPin = valid && discount > props.discountLimit && !props.unlocked;
  const settle = (method: "cash" | "upi") => {
    props.onSettle(method, discount, amount, needsPin ? pin : "");
    setPin("");
  };

  if (confirming)
    return (
      <Modal key="cancel" label={`Cancel ${table.name}`} onClose={props.onClose}>
        <form onSubmit={(e) => { e.preventDefault(); props.onCancelSession(pin); setPin(""); }}>
          <h2>Cancel this session?</h2>
          <p className="muted">
            {table.name} is freed at ₹0 instead of {inr(amount)}. The session stays in Earnings, marked Cancelled.
          </p>
          {!props.unlocked && <PinInput label="Owner PIN" value={pin} onChange={setPin} autoFocus />}
          {props.error && <p className="error" role="alert">{props.error}</p>}
          <div className="dialog-actions">
            <button type="button" className="btn" disabled={busy} onClick={() => { setConfirming(false); setPin(""); props.onClearError(); }}>Back to bill</button>
            <button className="btn danger main-width" disabled={busy || (!props.unlocked && pin.length < 4)}>Cancel at ₹0</button>
          </div>
        </form>
      </Modal>
    );

  return (
    <Modal key="bill" label={`Bill for ${table.name}`} onClose={props.onClose}>
      <h2>Bill for {table.name}</h2>
      {session.player && <p className="muted">{session.player}</p>}
      <dl className="bill">
        <div><dt>Time played</dt><dd>{duration(minutes)}</dd></div>
        {minutes < minMinutes && <div><dt>Minimum charge</dt><dd>{duration(minMinutes)}</dd></div>}
        <div><dt>Rate</dt><dd>{inr(session.rate)} an hour</dd></div>
        <div><dt>Table charge</dt><dd>{inr(amount)}</dd></div>
        <div>
          <dt><label htmlFor="discount">Discount in ₹</label></dt>
          <dd>
            <input
              id="discount"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={discountText}
              aria-invalid={!valid}
              onChange={(e) => setDiscountText(e.target.value.replace(/\D/g, ""))}
            />
          </dd>
        </div>
        <div className="total"><dt>To pay</dt><dd>{valid ? inr(amount - discount) : "–"}</dd></div>
      </dl>
      {!valid && <p className="error" role="alert">The discount cannot be more than {inr(amount)}.</p>}
      {needsPin && (
        <PinInput
          label={props.discountLimit ? `Owner PIN, for a discount over ${inr(props.discountLimit)}` : "Owner PIN, for any discount"}
          value={pin}
          onChange={setPin}
        />
      )}
      {props.error && <p className="error" role="alert">{props.error}</p>}
      <div className="dialog-actions">
        <button className="btn main" disabled={busy || !valid || (needsPin && pin.length < 4)} onClick={() => settle("cash")}>Paid by cash</button>
        <button className="btn main" disabled={busy || !valid || (needsPin && pin.length < 4)} onClick={() => settle("upi")}>Paid by UPI</button>
      </div>
      <div className="dialog-foot">
        <button className="link" disabled={busy} onClick={props.onClose}>{props.willResume ? "Keep playing" : "Close"}</button>
        <button className="link" disabled={busy} onClick={() => { setConfirming(true); setPin(""); props.onClearError(); }}>Started by mistake?</button>
      </div>
    </Modal>
  );
}
