"use client";

import { useEffect, useState } from "react";
import { reloadAfterSignIn } from "@/lib/auth/afterEmailSignIn";
import { buildNewPasswordPath } from "@/lib/auth/callbackNext";
import { setAuthNotice } from "@/lib/auth-notice";
import { Icon, ui } from "@/components/dashboard/dashboard-shell";

export type CodePurpose = "sign-in" | "new-password";

export const textLink =
  "rounded text-sm font-medium text-[#141312] underline decoration-[#B8AEA7] underline-offset-4 hover:decoration-[#141312] disabled:cursor-not-allowed disabled:opacity-50 outline-none focus-visible:decoration-[#141312] focus-visible:decoration-2";

/** Supabase sends one address at most one code a minute, and says nothing when it skips one. */
const RESEND_SECONDS = 60;

/** Null when it worked, otherwise what to tell the person. */
export async function postAuth(path: string, body: Record<string, string>): Promise<{ error: string; expired?: boolean } | null> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => null);
    return { error: data?.error || "Something went wrong. Please try again.", expired: data?.expired === true };
  } catch {
    return { error: "We could not reach PixeoCommerce. Check your connection and try again." };
  }
}

export const sendEmailCode = async (email: string) =>
  (await postAuth("/api/auth/email-code", { email: email.trim() }))?.error ?? null;

export function AuthAlert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-[#D7A6A6] bg-[#FFF5F5] p-3 text-sm text-[#A32929]">
      {children}
    </p>
  );
}

/** Signing in with an emailed code, on its own or on the way to a new password. */
export function EmailCodeForm({
  purpose,
  sent: alreadySent,
  email,
  onEmailChange,
  nextPath,
  onBack,
}: {
  purpose: CodePurpose;
  sent: boolean;
  email: string;
  onEmailChange: (email: string) => void;
  nextPath?: string | null;
  onBack: () => void;
}) {
  const [sent, setSent] = useState(alreadySent);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "check" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [wait, setWait] = useState(alreadySent ? RESEND_SECONDS : 0);
  const newPassword = purpose === "new-password";

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function send(again = false) {
    setBusy("send");
    setError(null);
    setResent(false);
    const problem = await sendEmailCode(email);
    setBusy(null);
    if (problem) return setError(problem);
    setSent(true);
    setWait(RESEND_SECONDS);
    setResent(again);
  }

  async function check() {
    setBusy("check");
    setError(null);
    setResent(false);
    const problem = await postAuth("/api/auth/email-code/verify", { email: email.trim(), code });
    if (problem) {
      setBusy(null);
      return setError(problem.error);
    }
    if (newPassword) {
      window.location.assign(buildNewPasswordPath(nextPath));
    } else {
      setAuthNotice("welcome");
      reloadAfterSignIn();
    }
  }

  return (
    <form
      noValidate
      aria-busy={Boolean(busy)}
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (sent) void check();
        else void send();
      }}
    >
      {error && <AuthAlert>{error}</AuthAlert>}

      {sent ? (
        <>
          <p role="status">
            {resent ? "We have sent another code if " : "If "}
            <strong className="break-words font-semibold">{email.trim()}</strong>
            {resent ? " has an account." : " has an account, a code is on its way."} It can take a minute to arrive.
          </p>
          <div>
            <label htmlFor="login-code" className={ui.label}>
              Code from the email
            </label>
            <input
              id="login-code"
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
              className={ui.input}
            />
          </div>
        </>
      ) : (
        <>
          <p>We will email you a code. Enter it here, then choose a new password.</p>
          <div>
            <label htmlFor="login-code-email" className={ui.label}>
              Email
            </label>
            <input
              id="login-code-email"
              type="email"
              autoFocus
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              className={ui.input}
            />
          </div>
        </>
      )}

      <button
        type="submit"
        disabled={Boolean(busy) || (sent ? code.replace(/ /g, "").length < 6 : !email.trim())}
        className={`${ui.primary} w-full`}
      >
        {busy === "check"
          ? "Checking…"
          : busy === "send" && !sent
            ? "Sending…"
            : sent
              ? newPassword
                ? "Continue"
                : "Sign in"
              : "Email me a code"}
        {!busy && <Icon name="arrow" />}
      </button>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <button type="button" onClick={onBack} disabled={Boolean(busy)} className={`min-h-11 ${textLink}`}>
          Back to sign in
        </button>
        {sent && (
          <button type="button" onClick={() => void send(true)} disabled={Boolean(busy) || wait > 0} className={`min-h-11 tabular-nums ${textLink}`}>
            {busy === "send" ? "Sending…" : wait > 0 ? `Send another code in ${wait}s` : "Send another code"}
          </button>
        )}
      </div>
    </form>
  );
}
