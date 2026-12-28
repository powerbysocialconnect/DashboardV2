"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { signOutHere } from "@/lib/auth/signOutHere";
import { buildLoginRedirectSearch } from "@/lib/auth/callbackNext";
import "./stall-invite.css";
import { siteWords } from "@/lib/stalls/siteWords";

type Problem = {
  title: string;
  body: string;
  /** What the person can do about it. */
  fix?: "sign-out" | "check-email" | "none";
};

/** Plain words for what the server said. The server's code decides, its text is the fallback. */
function problemFor(status: number, code: string | undefined, text: string | undefined, email: string | null): Problem {
  if (code === "EMAIL_NOT_CONFIRMED") {
    return {
      title: "Confirm your email first",
      body: "Open the confirmation email we sent when you signed up, confirm your address, then come back to this invite link.",
      fix: "check-email",
    };
  }
  if (code === "EMAIL_MISMATCH") {
    return {
      title: "This invite is for a different email",
      body: `You are signed in as ${email ?? "another account"}. Sign out, then sign in with the email address that received the invite.`,
      fix: "sign-out",
    };
  }
  if (code === "INVITE_EXPIRED") {
    return { title: "This invite has expired", body: "Ask the stall owner to send you a new one.", fix: "none" };
  }
  if (code === "INVITE_REVOKED") {
    return { title: "This invite was cancelled", body: "The stall owner cancelled it. Ask them to send a new one if you still need it.", fix: "none" };
  }
  if (code === "INVITE_ALREADY_USED") {
    return { title: "This invite was already used", body: "If that was you, the stall is in your site switcher.", fix: "none" };
  }
  if (code === "SEAT_LIMIT_REACHED") {
    return { title: "This stall is full", body: "It has reached its co-owner limit. Ask the owner to free a seat.", fix: "none" };
  }
  if (status === 429) {
    return { title: "Too many tries", body: "Wait a minute, then try again.", fix: "none" };
  }
  return {
    title: "We could not accept this invite",
    body: text || "Check the link in your email and try again.",
    fix: "none",
  };
}

type View =
  | { kind: "loading" }
  | { kind: "no-token" }
  | { kind: "signed-out" }
  | { kind: "ready"; email: string }
  | { kind: "working"; email: string }
  | { kind: "problem"; email: string | null; problem: Problem }
  | { kind: "done"; stallName: string; storeId: string; upgraded?: boolean };

export function StallInviteAccept() {
  const params = useSearchParams();
  const token = params.get("token")?.trim() ?? "";
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: "loading" });

  useEffect(() => {
    if (!token) {
      setView({ kind: "no-token" });
      return;
    }
    let cancelled = false;
    void createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (cancelled) return;
        const email = data.user?.email ?? null;
        setView(email ? { kind: "ready", email } : { kind: "signed-out" });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function accept(email: string) {
    setView({ kind: "working", email });
    try {
      const res = await fetch("/api/stalls/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setView({ kind: "problem", email, problem: problemFor(res.status, json.code, json.error, email) });
        return;
      }
      // Open this stall next time the dashboard loads.
      await fetch("/api/dashboard/active-store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: json.storeId }),
      }).catch(() => undefined);
      setView({ kind: "done", stallName: json.stallName || (json.upgraded ? "the store" : "the stall"), storeId: json.storeId, upgraded: json.upgraded === true });
    } catch {
      setView({
        kind: "problem",
        email,
        problem: { title: "We could not reach the server", body: "Check your connection and try again.", fix: "none" },
      });
    }
  }

  async function signOutAndBack() {
    try {
      await signOutHere(createClient());
    } catch {
      return setView({
        kind: "problem",
        email: null,
        problem: { title: "We could not sign you out", body: "Check your connection and try again.", fix: "sign-out" },
      });
    }
    const search = buildLoginRedirectSearch("/stalls/invite", `?token=${encodeURIComponent(token)}`);
    router.push(`/login${search}`);
  }

  const loginHref = `/login${buildLoginRedirectSearch("/stalls/invite", `?token=${encodeURIComponent(token)}`)}`;

  return (
    <main className="pc-invite">
      <div className="pc-invite-card" aria-live="polite">
        <p className="pc-invite-brand">PixeoCommerce Stalls</p>
        {view.kind === "loading" || view.kind === "working" ? (
          <>
            <h1>{view.kind === "working" ? "Accepting your invite" : "Checking your invite"}</h1>
            <p>One moment.</p>
          </>
        ) : null}

        {view.kind === "no-token" ? (
          <>
            <h1>This invite link is not complete</h1>
            <p>Open the link from your invite email again. If it still does not work, ask the stall owner to send a new one.</p>
          </>
        ) : null}

        {view.kind === "signed-out" ? (
          <>
            <h1>Sign in to join this stall</h1>
            <p>Use the email address that received the invite. New here? Create an account with that same address.</p>
            <div className="pc-invite-actions">
              <Link href={loginHref} className="pc-invite-btn is-primary">
                Sign in
              </Link>
              <Link href={`/register${buildLoginRedirectSearch("/stalls/invite", `?token=${encodeURIComponent(token)}`)}`} className="pc-invite-btn">
                Create an account
              </Link>
            </div>
          </>
        ) : null}

        {view.kind === "ready" ? (
          <>
            <h1>You have been invited to co-run a stall</h1>
            <p>
              You are signed in as <strong>{view.email}</strong>. A co-owner can manage items, orders, messages, shipping
              and the look of the stall. Billing, payouts and the stall link stay with the owner.
            </p>
            <div className="pc-invite-actions">
              <button type="button" className="pc-invite-btn is-primary" onClick={() => void accept(view.email)}>
                Accept invite
              </button>
              <button type="button" className="pc-invite-btn" onClick={() => void signOutAndBack()}>
                Use a different email
              </button>
            </div>
          </>
        ) : null}

        {view.kind === "problem" ? (
          <>
            <h1>{view.problem.title}</h1>
            <p role="alert">{view.problem.body}</p>
            <div className="pc-invite-actions">
              {view.problem.fix === "sign-out" ? (
                <button type="button" className="pc-invite-btn is-primary" onClick={() => void signOutAndBack()}>
                  Sign out and switch account
                </button>
              ) : null}
              {view.problem.fix === "check-email" && view.email ? (
                <button type="button" className="pc-invite-btn is-primary" onClick={() => void accept(view.email as string)}>
                  I confirmed it, try again
                </button>
              ) : null}
              <Link href="/dashboard/stall" className="pc-invite-btn">
                Go to my dashboard
              </Link>
            </div>
          </>
        ) : null}

        {view.kind === "done" ? (
          <>
            <h1>You are now a co-owner</h1>
            <p>
              <strong>{view.stallName}</strong> is ready. {siteWords(view.upgraded === true)("You can switch between your stalls from the stall switcher.")}
            </p>
            <div className="pc-invite-actions">
              <Link href="/dashboard/stall" className="pc-invite-btn is-primary">
                {siteWords(view.upgraded === true)("Open the stall dashboard")}
              </Link>
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}
