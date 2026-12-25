"use client";

import { useState, type FormEvent } from "react";
import { GoogleIcon } from "@/components/stalls/buyer/BuyIcon";
import { createClient } from "@/lib/supabase/client";
import { isLocalDevHost, isPlatformDomainHost } from "@/lib/stores/routing";
import "./chat.css";

export interface SignedInBuyer {
  email: string;
  name: string;
}

export interface SignIn {
  buyer: SignedInBuyer | null;
  /** The email of someone who is signed in but still has to enter one emailed code. */
  confirm: string | null;
}

export async function fetchSignIn(subdomain?: string): Promise<SignIn> {
  const query = subdomain ? `?subdomain=${encodeURIComponent(subdomain)}` : "";
  const res = await fetch(`/api/stalls/buyer/me${query}`, { cache: "no-store" }).catch(() => null);
  const json = res?.ok ? await res.json().catch(() => null) : null;
  return { buyer: json?.buyer ?? null, confirm: json?.confirm ?? null };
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

/** Leaves for Google and comes back to this path. False when Google cannot be reached. */
export async function startGoogle(returnTo: string) {
  const { error } = await createClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(returnTo)}` },
  });
  return !error;
}
export const GOOGLE_DOWN = "Google sign-in is not available right now. Use an email code.";

/**
 * Email and one-time code, or Google. On a stall's own domain the PixeoCommerce sign-in comes first.
 * Its own form, so never place it inside another one.
 */
export function BuyerSignIn({
  subdomain,
  next,
  look = "chat",
  kind,
  submitLabel = "Sign in",
  confirm = null,
  startError = "",
  onStep,
  onLeave,
  onSignedIn,
}: {
  subdomain?: string;
  next?: string;
  look?: keyof typeof LOOKS;
  kind?: "stall" | "store" | "both";
  /** What the code button does next. */
  submitLabel?: string;
  /** Already signed in with this email, which still needs one emailed code. */
  confirm?: string | null;
  startError?: string;
  /** Tells the parent which step shows, so it can change its title. */
  onStep?: (step: "email" | "code") => void;
  /** Runs just before the page is left, to keep what was typed. */
  onLeave?: () => void;
  onSignedIn: (buyer: SignedInBuyer) => void;
}) {
  const css = LOOKS[look];
  const [email, setEmail] = useState(confirm ?? "");
  /** The signed-in email is offered first. The person can still pick another one. */
  const [other, setOther] = useState(!confirm);
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  // Only ever shown after a fetch or a click, so window is there.
  const [ownHost] = useState(() => Boolean(subdomain) && onStallOwnHost());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(startError);
  const [resent, setResent] = useState(false);
  /** Set when the email field is left, so a half-typed address is only flagged after that. */
  const [leftEmail, setLeftEmail] = useState(false);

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
    const { buyer } = await fetchSignIn(subdomain);
    setBusy(false);
    if (!buyer) return setError("Could not sign you in. Please ask for a new code.");
    onSignedIn(buyer);
  }

  /** A stall on its own domain signs in on pixeocommerce.com and is handed back. */
  function handOff(google = false) {
    onLeave?.();
    window.location.assign(
      `/api/stalls/buyer/handoff?${new URLSearchParams({
        start: subdomain!,
        next: returnTo(),
        ...(google ? { with: "google" } : {}),
      })}`
    );
  }

  async function google() {
    setError("");
    if (ownHost) return handOff(true);
    onLeave?.();
    if (!(await startGoogle(returnTo()))) setError(GOOGLE_DOWN);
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

  const withGoogle = (
    <>
      <p className={css.or}>or</p>
      <button type="button" className={css.second} disabled={busy} onClick={() => void google()}>
        <GoogleIcon />
        Continue with Google
      </button>
    </>
  );

  const effectiveKind = kind ?? (look === "chat" ? "stall" : "both");
  if (!codeSent && !other) {
    return (
      <form className={css.form} onSubmit={submit} noValidate>
        <p className={css.text}>
          {effectiveKind === "stall"
            ? `You’re signed in as ${email}. Stalls need to know this email is yours, so enter one code from it. You only do this once.`
            : `You’re signed in as ${email}. Confirm this email is yours by entering one code from it. You only do this once.`}
        </p>
        {problem}
        <button type="submit" className={css.button} disabled={busy}>
          {busy ? "One moment..." : "Email me a code"}
        </button>
        <button
          type="button"
          className={css.link}
          disabled={busy}
          onClick={() => {
            setOther(true);
            setEmail("");
            setError("");
          }}
        >
          Use a different email
        </button>
        {withGoogle}
      </form>
    );
  }

  if (!codeSent) {
    return (
      <form className={css.form} onSubmit={submit} noValidate>
        {ownHost ? (
          <>
            <button type="button" className={css.button} disabled={busy} onClick={() => handOff()}>
              Continue with PixeoCommerce
            </button>
            <p className={css.or}>or</p>
          </>
        ) : null}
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
        <button type="submit" className={ownHost ? css.second : css.button} disabled={busy || !emailOk}>
          {busy ? "One moment..." : "Send code"}
        </button>
        {withGoogle}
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
