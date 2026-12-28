"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="sheet gate">
      <h1>This page could not load</h1>
      <p>Your records are safe. Check your internet connection, then try again.</p>
      <button className="btn main" onClick={reset}>Try again</button>
    </div>
  );
}
