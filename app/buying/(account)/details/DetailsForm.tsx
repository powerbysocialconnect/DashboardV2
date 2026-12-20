"use client";

import { useState, type FormEvent } from "react";

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  const json = res ? await res.json().catch(() => ({})) : {};
  return res?.ok ? null : String(json.error || "Could not connect. Please try again.");
}

export function DetailsForm({ name: saved, email, emails: on }: { name: string; email: string; emails: boolean }) {
  const [name, setName] = useState(saved);
  const [emails, setEmails] = useState(on);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function run(url: string, body: unknown, done: () => void) {
    setBusy(true);
    setError("");
    setNotice("");
    const problem = await post(url, body);
    setBusy(false);
    if (problem) return setError(problem);
    done();
  }
  const leave = () => window.location.assign("/buying/sign-in");

  return (
    <>
      {error ? <p className="pc-sd-message is-error" role="alert">{error}</p> : null}
      {notice ? <p className="pc-sd-message is-ok" role="status">{notice}</p> : null}
      <form
        className="pc-sd-card"
        style={{ display: "grid", gap: 12 }}
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run("/api/stalls/buyer/details", { name, emails }, () => setNotice("Saved."));
        }}
      >
        <label className="pc-sd-field">
          <span>Name</span>
          <input autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="pc-sd-field">
          <span>Email</span>
          <input type="email" value={email} readOnly />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44 }}>
          <input type="checkbox" role="switch" checked={emails} onChange={(e) => setEmails(e.target.checked)} />
          <span>Email me about messages and offers</span>
        </label>
        <button type="submit" className="pc-sd-btn is-primary" disabled={busy}>Save</button>
      </form>
      <button
        type="button"
        className="pc-sd-btn"
        disabled={busy}
        onClick={() => void run("/api/stalls/buyer/signout", undefined, leave)}
      >
        Sign out
      </button>
      <form
        className="pc-sd-card"
        style={{ display: "grid", gap: 12 }}
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run("/api/stalls/buyer/delete", { confirm }, leave);
        }}
      >
        <h2 style={{ margin: 0 }}>Delete account</h2>
        <p className="pc-sd-hint" style={{ margin: 0 }}>
          This removes your sign-in, profile and chats. Order records we must keep by law stay. It cannot be undone.
        </p>
        <label className="pc-sd-field">
          <span>Type DELETE to confirm</span>
          <input autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        <button type="submit" className="pc-sd-btn is-danger" disabled={busy || confirm !== "DELETE"}>
          Delete my account
        </button>
      </form>
    </>
  );
}
