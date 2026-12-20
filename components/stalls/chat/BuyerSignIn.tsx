"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { isLocalDevHost, isPlatformDomainHost } from "@/lib/stores/routing";
import "./chat.css";

export interface SignedInBuyer {
  email: string;
  name: string;
}

export async function fetchBuyer(subdomain?: string): Promise<SignedInBuyer | null> {
  const query = subdomain ? `?subdomain=${encodeURIComponent(subdomain)}` : "";
  const res = await fetch(`/api/stalls/buyer/me${query}`, { cache: "no-store" }).catch(() => null);
  return res?.ok ? ((await res.json()).buyer ?? null) : null;
}

/** A stall on its own domain, which cannot see the pixeocommerce.com sign-in. Browser only. */
export function onStallOwnHost() {
  const host = window.location.host;
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";
  return !isPlatformDomainHost(host, root) && !isLocalDevHost(host) && !host.endsWith(".vercel.app");
}

const LOOKS = {
  chat: {
    field: "pc-chat-field",
    button: "pc-chat-btn is-primary is-wide",
    second: "pc-chat-btn is-wide",
    error: "pc-chat-error",
    hint: "pc-chat-hint",
  },
  dashboard: {
    field: "pc-sd-field",
    button: "pc-sd-btn is-primary",
    second: "pc-sd-btn",
    error: "pc-sd-message is-error",
    hint: "pc-sd-hint",
  },
};

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const json = res ? await res.json().catch(() => ({})) : {};
  return res?.ok ? null : String(json.error || "Could not connect. Please try again.");
}

/** Email and one-time code, or Google. Its own form, so never place it inside another one. */
export function BuyerSignIn({
  subdomain,
  next,
  askName = false,
  look = "chat",
  onSignedIn,
}: {
  subdomain?: string;
  next?: string;
  askName?: boolean;
  look?: keyof typeof LOOKS;
  onSignedIn: (buyer: SignedInBuyer) => void;
}) {
  const css = LOOKS[look];
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [ownHost, setOwnHost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setOwnHost(onStallOwnHost()), []);

  const returnTo = () => next || `${window.location.pathname}${window.location.search}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (askName && !name.trim()) return setError("Add your name.");
    if (!email.trim()) return setError("Add your email.");
    setBusy(true);
    setError("");
    const problem = codeSent
      ? await post("/api/stalls/buyer/verify", { email, code, name, subdomain })
      : await post("/api/stalls/buyer/code", { email });
    if (problem) {
      setBusy(false);
      return setError(problem);
    }
    if (!codeSent) {
      setBusy(false);
      return setCodeSent(true);
    }
    const buyer = await fetchBuyer(subdomain);
    setBusy(false);
    if (!buyer) return setError("Could not sign you in. Please ask for a new code.");
    onSignedIn({ ...buyer, name: buyer.name || name.trim() });
  }

  async function google() {
    setError("");
    if (ownHost && subdomain) {
      // A stall on its own domain signs in on pixeocommerce.com and is handed back.
      window.location.assign(
        `/api/stalls/buyer/handoff?${new URLSearchParams({ start: subdomain, next: returnTo() })}`
      );
      return;
    }
    const { error: failed } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(returnTo())}` },
    });
    if (failed) setError("Google sign-in is not available right now. Use an email code.");
  }

  return (
    <form onSubmit={submit} noValidate>
      {askName ? (
        <label className={css.field}>
          <span>Your name</span>
          <input autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      ) : null}
      <label className={css.field}>
        <span>Email</span>
        <input
          type="email"
          autoComplete="email"
          readOnly={codeSent}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      {codeSent ? (
        <>
          <p className={css.hint} role="status">
            We emailed a code to {email}. Check spam if it is not there.
          </p>
          <label className={css.field}>
            <span>Code from the email</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={11}
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
        </>
      ) : null}
      {error ? (
        <p className={css.error} role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className={css.button} disabled={busy}>
        {busy ? "One moment..." : codeSent ? "Confirm code" : "Email me a code"}
      </button>
      {codeSent ? (
        <button
          type="button"
          className={css.second}
          onClick={() => {
            setCodeSent(false);
            setCode("");
            setError("");
          }}
        >
          Change email or send again
        </button>
      ) : (
        <button type="button" className={css.second} onClick={() => void google()}>
          Continue with Google
        </button>
      )}
    </form>
  );
}
