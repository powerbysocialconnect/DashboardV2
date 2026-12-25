"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BuyerPlainFrame } from "@/components/stalls/buyer/BuyerFrame";
import { BuyerSignIn, GOOGLE_DOWN, fetchSignIn, startGoogle } from "@/components/stalls/chat/BuyerSignIn";

type Handoff = { subdomain: string; returnUrl: string; state: string };

export function SignInClient({
  next,
  handoff,
  withGoogle = false,
}: {
  next: string;
  handoff: Handoff | null;
  /** Google was already picked on the stall, so do not ask again. */
  withGoogle?: boolean;
}) {
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [startError, setStartError] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [here, setHere] = useState<string>();
  const started = useRef(false);

  const finish = useCallback(async () => {
    if (!handoff) return window.location.replace(next);
    // Signed in here: hand the buyer back to the stall's own domain.
    const res = await fetch("/api/stalls/buyer/handoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(handoff),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok && json.redirect) return window.location.replace(json.redirect);
    setError(json.error || "Could not send you back. Go back and try again.");
  }, [handoff, next]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Come back here after Google, with the hand-off still in the address. Without "with", so Google starts only once.
    const url = new URL(window.location.href);
    url.searchParams.delete("with");
    const path = `${url.pathname}${url.search}`;
    setHere(path);
    void fetchSignIn().then(async (found) => {
      if (found.buyer) return finish();
      if (withGoogle) {
        window.history.replaceState(null, "", path);
        if (await startGoogle(path)) return;
        setStartError(GOOGLE_DOWN);
      }
      setConfirm(found.confirm);
      setReady(true);
    });
  }, [finish, withGoogle]);

  return (
    <BuyerPlainFrame>
      <section className="pc-buy-sign-in">
        <h1>
          {step === "code" ? "Check your email" : confirm ? "Confirm your email" : handoff && !ready && !error ? "One moment" : "Sign in"}
        </h1>
        {step === "email" && !confirm && (ready || !handoff) ? (
          <p className="pc-buy-text">See your orders from every store and stall, and your messages.</p>
        ) : null}
        {error ? (
          <p className="pc-buy-error" role="alert">
            {error}
          </p>
        ) : null}
        {ready ? (
          <BuyerSignIn
            look="dashboard"
            kind="both"
            next={here}
            confirm={confirm}
            startError={startError}
            onStep={setStep}
            onSignedIn={() => void finish()}
          />
        ) : error ? null : (
          <p className="pc-buy-hint" role="status">
            {handoff ? "Checking your PixeoCommerce sign-in..." : "One moment..."}
          </p>
        )}
      </section>
    </BuyerPlainFrame>
  );
}
