"use client";

import { useEffect, useState, type FormEvent } from "react";
import { GoogleIcon } from "@/components/stalls/buyer/BuyIcon";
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
  /** On a stall, in the stall's own colours and fonts. */
  chat: {
    form: "pc-msg-form",
    field: "pc-chat-field",
    button: "pc-chat-btn is-primary is-wide",
    second: "pc-chat-btn is-wide",
    link: "pc-msg-link",
    error: "pc-chat-error",
    text: "pc-msg-text",
    or: "pc-msg-or",
  },
  /** On the buyer pages. */
  dashboard: {
    form: "pc-buy-stack",
    field: "pc-buy-field",
    button: "pc-buy-btn is-primary is-wide",
    second: "pc-buy-btn is-wide",
    link: "pc-buy-link",
    error: "pc-buy-error",
    text: "pc-buy-text",
    or: "pc-buy-or",
  },
};

/** The email setting decides how long codes are, so any length the server takes is fine here. */
const CODE = /^\d{6,10}$/;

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
  look = "chat",
  submitLabel = "Sign in",
  onStep,
  onSignedIn,
}: {
  subdomain?: string;
  next?: string;
  look?: keyof typeof LOOKS;
  /** What the code button does next. */
  submitLabel?: string;
  /** Tells the parent which step shows, so it can change its title. */
  onStep?: (step: "email" | "code") => void;
  onSignedIn: (buyer: SignedInBuyer) => void;
}) {
  const css = LOOKS[look];
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [ownHost, setOwnHost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resent, setResent] = useState(false);
  /** Set when the email field is left, so a half-typed address is only flagged after that. */
  const [leftEmail, setLeftEmail] = useState(false);

  useEffect(() => setOwnHost(onStallOwnHost()), []);

  const returnTo = () => next || `${window.location.pathname}${window.location.search}`;

  function show(next: "email" | "code") {
    setCodeSent(next === "code");
    setCode("");
    setError("");
    setResent(false);
    onStep?.(next);
  }

  async function sendCode(again = false) {
    setBusy(true);
    setError("");
    setResent(false);
    const problem = await post("/api/stalls/buyer/code", { email });
    setBusy(false);
    if (problem) return setError(problem);
    show("code");
    setResent(again);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!codeSent) {
      if (!email.trim()) return setError("Add your email.");
      return sendCode();
    }
    if (!CODE.test(code)) return setError("Enter the code from the email.");
    setBusy(true);
    setError("");
    setResent(false);
    const problem = await post("/api/stalls/buyer/verify", { email, code, subdomain });
    if (problem) {
      setBusy(false);
      return setError(problem);
    }
    const buyer = await fetchBuyer(subdomain);
    setBusy(false);
    if (!buyer) return setError("Could not sign you in. Please ask for a new code.");
    onSignedIn(buyer);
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

  const change = (
    <button type="button" className={css.link} disabled={busy} onClick={() => show("email")}>
      Change email
    </button>
  );
  const problem = error ? (
    <p className={css.error} role="alert">
      {error}
    </p>
  ) : null;

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const emailHint =
    !error && leftEmail && email.trim() && !emailOk ? (
      <p className={css.error} role="alert">
        Enter a valid email address.
      </p>
    ) : null;

  if (!codeSent) {
    return (
      <form className={css.form} onSubmit={submit} noValidate>
        <label className={css.field}>
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            aria-invalid={error || emailHint ? true : undefined}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setLeftEmail(true)}
          />
        </label>
        {problem ?? emailHint}
        <button type="submit" className={css.button} disabled={busy || !emailOk}>
          {busy ? "One moment..." : "Send code"}
        </button>
        <p className={css.or}>or</p>
        <button type="button" className={css.second} disabled={busy} onClick={() => void google()}>
          <GoogleIcon />
          Continue with Google
        </button>
      </form>
    );
  }

  return (
    <form className={css.form} onSubmit={submit} noValidate>
      {look === "chat" ? (
        <p className={css.text} role="status">
          {resent ? "We sent a new code to" : "We emailed a code to"} {email}.
        </p>
      ) : (
        <p className={css.text}>We sent a code to {email}.</p>
      )}
      {look === "chat" ? change : null}
      <label className={css.field}>
        <span>Code from the email</span>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={look === "chat" ? "Enter the code" : undefined}
          autoFocus
          value={code}
          aria-invalid={error ? true : undefined}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
        />
      </label>
      {problem}
      <button type="submit" className={css.button} disabled={busy || !CODE.test(code)}>
        {busy ? "One moment..." : submitLabel}
      </button>
      <div className={`${css.form}-links`}>
        {look === "dashboard" ? change : null}
        <button type="button" className={css.link} disabled={busy} onClick={() => void sendCode(true)}>
          Send a new code
        </button>
      </div>
      {look === "dashboard" ? (
        <p className="pc-buy-ok" role="status">
          {resent ? `We sent a new code to ${email}.` : ""}
        </p>
      ) : null}
    </form>
  );
}
