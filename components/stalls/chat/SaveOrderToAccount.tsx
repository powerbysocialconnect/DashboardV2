"use client";

import { useState } from "react";
import { BuyerSignIn } from "./BuyerSignIn";

/** Offered on the order page reached by the private link. Checkout itself stays a guest checkout. */
export function SaveOrderToAccount({ orderId, token, subdomain }: { orderId: string; token: string; subdomain?: string }) {
  const [step, setStep] = useState<"offer" | "sign_in" | "saved">("offer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/stalls/buyer/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, token }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (res?.ok) return setStep("saved");
    if (json.code === "sign_in") return setStep("sign_in");
    setError(json.error || "Could not save the order. Please try again.");
  }

  return (
    <section className="pc-sd-card" style={{ display: "grid", gap: 12 }}>
      <h2 style={{ margin: 0 }}>Save this order to an account</h2>
      {step === "saved" ? (
        <p className="pc-sd-hint" role="status" style={{ margin: 0 }}>
          Saved. It is now under Buying, Orders in your account.
        </p>
      ) : (
        <p className="pc-sd-hint" style={{ margin: 0 }}>
          Optional. See your orders and messages from every stall in one place. No password.
        </p>
      )}
      {error ? (
        <p className="pc-sd-message is-error" role="alert">
          {error}
        </p>
      ) : null}
      {step === "offer" ? (
        <button type="button" className="pc-sd-btn" style={{ minHeight: 44 }} disabled={busy} onClick={() => void save()}>
          {busy ? "Saving..." : "Save this order"}
        </button>
      ) : null}
      {step === "sign_in" ? <BuyerSignIn look="dashboard" subdomain={subdomain} onSignedIn={() => void save()} /> : null}
    </section>
  );
}
