"use client";

import { useState, type FormEvent } from "react";
import { StallSheet } from "@/components/stalls/StallSheet";
import { BuyIcon } from "@/components/stalls/buyer/BuyIcon";

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  const json = res ? await res.json().catch(() => ({})) : {};
  return res?.ok ? null : String(json.error || "Could not connect. Please try again.");
}

type Part = "profile" | "emails" | "account" | "delete";

export function DetailsForm({ name: first, email, emails: on }: { name: string; email: string; emails: boolean }) {
  const [saved, setSaved] = useState(first);
  const [name, setName] = useState(first);
  const [emails, setEmails] = useState(on);
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ part: Part; text: string; bad?: boolean } | null>(null);

  async function run(part: Part, url: string, body: unknown, done: () => void) {
    setBusy(true);
    setNote(null);
    const problem = await post(url, body);
    setBusy(false);
    if (problem) return setNote({ part, text: problem, bad: true });
    done();
  }
  const leave = () => window.location.assign("/buying/sign-in");
  const say = (part: Part) =>
    note?.part === part ? (
      <p className={note.bad ? "pc-buy-error" : "pc-buy-ok"} role={note.bad ? "alert" : "status"}>
        {note.text}
      </p>
    ) : null;

  return (
    <div className="pc-buy-details">
      <form
        className="pc-buy-card"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run("profile", "/api/stalls/buyer/details", { name, emails }, () => {
            setSaved(name.trim());
            setNote({ part: "profile", text: "Saved." });
          });
        }}
      >
        <h2>Profile</h2>
        <div className="pc-buy-pair">
          <label className="pc-buy-field">
            <span>Name</span>
            <input autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="pc-buy-field">
            <span>Email</span>
            <input type="email" value={email} readOnly />
          </label>
        </div>
        {say("profile")}
        <button type="submit" className="pc-buy-btn is-primary" disabled={busy}>
          Save changes
        </button>
      </form>

      <section className="pc-buy-card">
        <h2>Email notifications</h2>
        <div className="pc-buy-toggle">
          <span id="buy-new-messages">
            <strong>New messages</strong>
            <span>Replies and updates to offers.</span>
          </span>
          <span className="pc-buy-toggle-word" aria-hidden="true">
            {emails ? "On" : "Off"}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={emails}
            aria-labelledby="buy-new-messages"
            disabled={busy}
            onClick={() => {
              // Saved with the name on record, so a half-typed name is not saved by the switch.
              if (!saved) return setNote({ part: "emails", text: "Add your name above first.", bad: true });
              const next = !emails;
              void run("emails", "/api/stalls/buyer/details", { name: saved, emails: next }, () => setEmails(next));
            }}
          >
            {emails ? <BuyIcon name="check" size={14} /> : null}
            <i />
          </button>
        </div>
        {say("emails")}
      </section>

      <section className="pc-buy-card">
        <h2>Account</h2>
        <div className="pc-buy-row">
          <button
            type="button"
            className="pc-buy-btn"
            disabled={busy}
            onClick={() => void run("account", "/api/stalls/buyer/signout", undefined, leave)}
          >
            Sign out
          </button>
          <button
            type="button"
            className="pc-buy-btn is-danger"
            disabled={busy}
            onClick={() => {
              setConfirm("");
              setNote(null);
              setDeleting(true);
            }}
          >
            Delete account
          </button>
        </div>
        {say("account")}
        <p className="pc-buy-hint">You’ll be asked to confirm deletion.</p>
      </section>

      <StallSheet open={deleting} title="Delete account" onClose={() => setDeleting(false)}>
        <form
          className="pc-buy-stack"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void run("delete", "/api/stalls/buyer/delete", { confirm }, leave);
          }}
        >
          <p>This removes your sign-in, profile and chats. Order records we must keep by law stay. It cannot be undone.</p>
          <label className="pc-buy-field">
            <span>Type DELETE to confirm</span>
            <input autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          {say("delete")}
          <div className="pc-buy-row">
            <button type="button" className="pc-buy-btn" onClick={() => setDeleting(false)}>
              Cancel
            </button>
            <button type="submit" className="pc-buy-btn is-danger" disabled={busy || confirm !== "DELETE"}>
              Delete my account
            </button>
          </div>
        </form>
      </StallSheet>
    </div>
  );
}
