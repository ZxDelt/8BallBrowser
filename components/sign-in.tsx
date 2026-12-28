"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { signIn } from "@/app/actions";

export function SignInForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  return (
    <form
      className="sheet gate"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          try {
            const result = await signIn(password);
            if (result.ok) router.replace("/");
            else setError(result.error);
          } catch {
            setError("Could not sign in. Check your connection, then try again.");
          }
        });
      }}
    >
      <h1>Staff sign-in</h1>
      <p className="muted">This device stays signed in for 30 days.</p>
      <label className="field">
        <span>Staff password</span>
        <input type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn main" disabled={busy || !password}>Sign in</button>
    </form>
  );
}
