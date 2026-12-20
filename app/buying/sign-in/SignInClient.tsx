"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BuyerPlainFrame } from "@/components/stalls/buyer/BuyerFrame";
import { BuyerSignIn, fetchBuyer } from "@/components/stalls/chat/BuyerSignIn";

type Handoff = { subdomain: string; returnUrl: string; state: string };

export function SignInClient({ next, handoff }: { next: string; handoff: Handoff | null }) {
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<"email" | "code">("email");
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
    setError(json.error || "Could not send you back to the stall. Go back and try again.");
  }, [handoff, next]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void fetchBuyer().then((buyer) => (buyer ? finish() : setReady(true)));
  }, [finish]);

  // Come back here after Google, with the hand-off still in the address.
  const [here, setHere] = useState<string>();
  useEffect(() => setHere(`${window.location.pathname}${window.location.search}`), []);

  return (
    <BuyerPlainFrame>
      <section className="pc-buy-card pc-buy-sign-in">
        <h1>{step === "code" ? "Check your email" : "Sign in"}</h1>
        {step === "email" ? <p className="pc-buy-text">See your orders and messages from every stall.</p> : null}
        {error ? (
          <p className="pc-buy-error" role="alert">
            {error}
          </p>
        ) : null}
        {ready ? (
          <BuyerSignIn look="dashboard" next={here} onStep={setStep} onSignedIn={() => void finish()} />
        ) : (
          <p className="pc-buy-hint" role="status">
            One moment...
          </p>
        )}
      </section>
    </BuyerPlainFrame>
  );
}
