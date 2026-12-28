"use client";

import { useState, useTransition } from "react";
import { addTable, removeTable, saveRate, saveSettings, saveTable } from "@/app/actions";
import { CLOTHS, type Cloth, type HallTable, type Result, type Settings, type TableType } from "@/lib/types";

function useSave() {
  const [busy, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const run = (action: () => Promise<Result>, success?: string) =>
    startTransition(async () => {
      let result: Result;
      try {
        result = await action();
      } catch {
        result = { ok: false, error: "Could not reach the app. Check that it is still running, then try again." };
      }
      setMessage(result.ok ? (success ? { text: success, bad: false } : null) : { text: result.error, bad: true });
    });
  const note = (
    <p className={message?.bad ? "note error" : "note"} role="status">{message?.text}</p>
  );
  return { busy, run, note, clear: () => setMessage(null) };
}

export function TypePanel({ type, tables }: { type: TableType; tables: HallTable[] }) {
  const { busy, run, note, clear } = useSave();
  const [rate, setRate] = useState(String(type.rate));
  return (
    <section className="sheet" aria-labelledby={`s-${type.kind}`}>
      <h2 id={`s-${type.kind}`}>{type.label} tables</h2>
      <form
        className="rate"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveRate(type.kind, Number(rate)), "Rate saved. Tables already playing keep their old rate.");
        }}
      >
        <label className="field">
          <span>Rate per hour in ₹</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            value={rate}
            onChange={(e) => { clear(); setRate(e.target.value.replace(/\D/g, "")); }}
          />
        </label>
        <button className="btn main" disabled={busy || rate === String(type.rate)}>Save rate</button>
      </form>
      {note}
      <ul className="table-rows">
        {tables.map((t) => <TableRow key={t.id} table={t} />)}
      </ul>
      {tables.length === 0 && <p className="muted">No {type.label.toLowerCase()} tables yet.</p>}
      <button className="btn wide" disabled={busy} onClick={() => run(() => addTable(type.kind))}>
        Add {type.kind === "pool" ? "an 8-ball" : "a snooker"} table
      </button>
    </section>
  );
}

function TableRow({ table }: { table: HallTable }) {
  const { busy, run, note, clear } = useSave();
  const [name, setName] = useState(table.name);
  const [cloth, setCloth] = useState<Cloth>(table.cloth);
  const [confirming, setConfirming] = useState(false);
  const changed = name.trim() !== table.name || cloth !== table.cloth;
  return (
    <li>
      <form onSubmit={(e) => { e.preventDefault(); run(() => saveTable(table.id, name, cloth), "Saved."); }}>
        <input
          className="row-name"
          aria-label={`Name of ${table.name}`}
          value={name}
          maxLength={24}
          autoComplete="off"
          onChange={(e) => { clear(); setName(e.target.value); }}
        />
        <fieldset className="swatches">
          <legend className="sr-only">Cloth colour of {table.name}</legend>
          {CLOTHS.map((c) => (
            <label key={c} title={`${c[0].toUpperCase()}${c.slice(1)} cloth`}>
              <input type="radio" name={`cloth-${table.id}`} checked={cloth === c} aria-label={c} onChange={() => { clear(); setCloth(c); }} />
              <span className={`swatch cloth-${c}`} />
            </label>
          ))}
        </fieldset>
        {changed ? (
          <button className="btn main" disabled={busy}>Save</button>
        ) : confirming ? (
          <button key="yes" type="button" className="btn danger" disabled={busy} onBlur={() => setConfirming(false)} autoFocus
            onClick={() => { setConfirming(false); run(() => removeTable(table.id)); }}>Yes, remove</button>
        ) : (
          <button key="ask" type="button" className="btn" disabled={busy} aria-label={`Remove ${table.name}`} onClick={() => setConfirming(true)}>Remove</button>
        )}
      </form>
      {note}
    </li>
  );
}

const HOURS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

export function HallForm({ settings }: { settings: Settings }) {
  const { busy, run, note, clear } = useSave();
  const [name, setName] = useState(settings.hallName);
  const [min, setMin] = useState(String(settings.minMinutes));
  const [limit, setLimit] = useState(String(settings.discountLimit));
  const [hour, setHour] = useState(settings.dayStartHour);
  return (
    <section className="sheet" aria-labelledby="s-hall">
      <h2 id="s-hall">Your hall</h2>
      <form className="hall-form" onSubmit={(e) => { e.preventDefault(); run(() => saveSettings(name, Number(min), hour, Number(limit)), "Saved."); }}>
        <label className="field">
          <span>Hall name</span>
          <input value={name} maxLength={40} autoComplete="off" onChange={(e) => { clear(); setName(e.target.value); }} />
        </label>
        <label className="field">
          <span>Minimum charge in minutes</span>
          <input inputMode="numeric" autoComplete="off" value={min} onChange={(e) => { clear(); setMin(e.target.value.replace(/\D/g, "")); }} />
          <small>0 means no minimum. Changes also apply to tables playing now.</small>
        </label>
        <label className="field">
          <span>Discount limit in ₹</span>
          <input inputMode="numeric" autoComplete="off" value={limit} onChange={(e) => { clear(); setLimit(e.target.value.replace(/\D/g, "")); }} />
          <small>Staff can give up to this much on a bill. Anything more needs the owner PIN.</small>
        </label>
        <label className="field">
          <span>A new day starts at</span>
          <select value={hour} onChange={(e) => { clear(); setHour(Number(e.target.value)); }}>
            {HOURS.map((h) => <option key={h} value={h}>{h === 0 ? "Midnight" : `${h} am`}</option>)}
          </select>
          <small>Bills paid before this hour count towards the night before.</small>
        </label>
        <button className="btn main" disabled={busy}>Save hall details</button>
      </form>
      {note}
    </section>
  );
}
