"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { changePin, createPin, lock, unlock } from "@/app/actions";
import type { Result } from "@/lib/types";

export function PinInput(props: { label: string; value: string; onChange: (pin: string) => void; autoFocus?: boolean }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      <input
        className="pin"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={8}
        autoFocus={props.autoFocus}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value.replace(/\D/g, ""))}
      />
    </label>
  );
}

function usePinForm() {
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<Result>, onDone?: () => void) =>
    startTransition(async () => {
      try {
        const result = await action();
        setError(result.ok ? null : result.error);
        if (result.ok) onDone?.();
      } catch {
        setError("Could not reach the app. Check that it is still running, then try again.");
      }
    });
  return { busy, error, setError, run };
}

const MISMATCH = "The two PINs do not match.";

/** Shown in place of a locked page. */
export function PinGate({ page, exists }: { page: string; exists: boolean }) {
  const { busy, error, setError, run } = usePinForm();
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  return (
    <form
      className="sheet gate"
      onSubmit={(e) => {
        e.preventDefault();
        if (exists) return run(async () => {
          const result = await unlock(pin);
          if (!result.ok) setPin("");
          return result;
        });
        if (pin !== again) return setError(MISMATCH);
        run(() => createPin(pin));
      }}
    >
      <h1>{exists ? `${page} is locked` : "Create the owner PIN"}</h1>
      <p className="muted">
        {exists
          ? "Enter the owner PIN to open it for 15 minutes."
          : "It locks Setup, Earnings and cancelling a session. Staff can still start, pause and bill tables without it."}
      </p>
      <PinInput label={exists ? "Owner PIN" : "New PIN, 4 to 8 digits"} value={pin} onChange={setPin} autoFocus />
      {!exists && <PinInput label="New PIN again" value={again} onChange={setAgain} />}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn main" disabled={busy || pin.length < 4}>{exists ? "Unlock" : "Create PIN"}</button>
    </form>
  );
}

/** Locks by hand, and refreshes the page the moment the 15 minutes end. */
export function LockButton({ remainingMs }: { remainingMs: number }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  useEffect(() => {
    const id = setTimeout(() => router.refresh(), remainingMs + 500);
    return () => clearTimeout(id);
  }, [remainingMs, router]);
  return (
    <button className="btn lock" disabled={busy} onClick={() => startTransition(async () => { await lock(); })}>
      Lock
    </button>
  );
}

export function ChangePinForm() {
  const { busy, error, setError, run } = usePinForm();
  const [old, setOld] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [saved, setSaved] = useState(false);
  const edit = (set: (v: string) => void) => (v: string) => { setSaved(false); set(v); };
  return (
    <section className="sheet" aria-labelledby="s-pin">
      <h2 id="s-pin">Owner PIN</h2>
      <form
        className="hall-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (pin !== again) return setError(MISMATCH);
          run(() => changePin(old, pin), () => { setOld(""); setPin(""); setAgain(""); setSaved(true); });
        }}
      >
        <PinInput label="Current PIN" value={old} onChange={edit(setOld)} />
        <PinInput label="New PIN, 4 to 8 digits" value={pin} onChange={edit(setPin)} />
        <PinInput label="New PIN again" value={again} onChange={edit(setAgain)} />
        <button className="btn main" disabled={busy || old.length < 4 || pin.length < 4}>Change PIN</button>
      </form>
      <p className={error ? "note error" : "note"} role="status">{error ?? (saved ? "PIN changed. Other devices are locked." : "")}</p>
    </section>
  );
}
