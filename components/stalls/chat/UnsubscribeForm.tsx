"use client";

import { useState } from "react";
import "./chat.css";

export function UnsubscribeForm({ email, token }: { email: string; token: string }) {
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(on: boolean) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/stalls/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, k: token, on }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("We could not save that. Please try again.");
    setOff(!on);
  }

  return (
    <div className="pc-chat-page">
      <main className="pc-chat-state">
        <h1>{off ? "Stall emails are off" : "Turn off stall emails?"}</h1>
        <p>
          {off
            ? `${email} will not get emails about stall messages or offers.`
            : `${email} will stop getting emails about stall messages and offers, including private chat links.`}
        </p>
        <button type="button" className="pc-chat-btn is-primary" disabled={busy} onClick={() => void save(off)}>
          {off ? "Turn them back on" : "Turn off stall emails"}
        </button>
        {error ? (
          <p className="pc-chat-error" role="alert">
            {error}
          </p>
        ) : null}
      </main>
    </div>
  );
}
