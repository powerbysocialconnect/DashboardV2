"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BuyerSignIn, fetchBuyer } from "@/components/stalls/chat/BuyerSignIn";

type Handoff = { subdomain: string; returnUrl: string; state: string };

export function SignInClient({ next, handoff }: { next: string; handoff: Handoff | null }) {
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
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
    <div className="pc-sd-wrap is-bare" style={{ minHeight: "100dvh", background: "#f7f6f4" }}>
      <main style={{ maxWidth: 420, margin: "0 auto", padding: "48px 16px", display: "grid", gap: 14 }}>
        <span className="pc-sd-brand">
          pixeo<b>stall</b>
        </span>
        <h1 style={{ margin: 0 }}>Sign in</h1>
        <p className="pc-sd-hint" style={{ margin: 0 }}>
          See your orders and messages from every stall. No password.
        </p>
        {error ? <p className="pc-sd-message is-error" role="alert">{error}</p> : null}
        {ready ? (
          <section className="pc-sd-card">
            <BuyerSignIn look="dashboard" next={here} onSignedIn={() => void finish()} />
          </section>
        ) : (
          <p className="pc-sd-hint" role="status">One moment...</p>
        )}
      </main>
    </div>
  );
}
