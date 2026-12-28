"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { buildBuyerPagesUrl } from "@/lib/stores/routing";
import { BuyerSignIn, fetchSignIn } from "./BuyerSignIn";
import "@/components/stalls/buyer/buyer.css";

/** Offered on the order page reached by the private link or post-checkout success page. Checkout itself stays a guest checkout. */
export function SaveOrderToAccount({
  orderId,
  token,
  subdomain,
  skipHref,
  kind = "stall",
  onInteract,
  upgraded,
}: {
  orderId: string;
  token: string;
  subdomain?: string;
  /** Right after checkout: where "Continue without an account" goes. */
  skipHref?: string;
  kind?: "stall" | "store";
  onInteract?: () => void;
  /** The stall has since moved to a store plan. */
  upgraded?: boolean;
}) {
  const [step, setStep] = useState<"offer" | "sign_in" | "saved">("offer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [currentHost, setCurrentHost] = useState<string | null>(null);
  useEffect(() => {
    setCurrentHost(window.location.host);
  }, []);
  const buyingOrderUrl = buildBuyerPagesUrl(`/buying/orders/${orderId}`, currentHost);

  async function save() {
    onInteract?.();
    setBusy(true);
    setError("");
    const res = await fetch("/api/stalls/buyer/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, token, subdomain }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    if (json.code === "sign_in") {
      setConfirm((await fetchSignIn(subdomain)).confirm);
      setStep("sign_in");
    }
    setBusy(false);
    if (res?.ok) return setStep("saved");
    if (json.code === "sign_in") return;
    setError(json.error || "Could not save the order. Please try again.");
  }

  const card = (
    <section className="pc-buy-card pc-buy-save">
      <h2>{step === "saved" ? "Order saved" : "Save this order to your account"}</h2>
      {step === "saved" ? (
        <p className="pc-buy-text" role="status">
          {kind === "store"
            ? "It is now with your other orders in Your buying."
            : upgraded
              ? "It is now with your other orders in Your buying."
              : "It is now with your other stall orders in Your buying."}
        </p>
      ) : (
        <p className="pc-buy-text">
          {kind === "store"
            ? "Optional. An account keeps your store and stall orders together."
            : "Optional. An account keeps your orders and messages together."}
        </p>
      )}
      {error ? (
        <p className="pc-buy-error" role="alert">
          {error}
        </p>
      ) : null}
      {step === "offer" ? (
        <button type="button" className="pc-buy-btn is-primary" disabled={busy} onClick={() => void save()}>
          {busy ? "Saving..." : "Save this order to your account"}
        </button>
      ) : null}
      {step === "sign_in" ? (
        <BuyerSignIn
          look="dashboard"
          kind={kind}
          subdomain={subdomain}
          confirm={confirm}
          submitLabel="Sign in and save"
          onSignedIn={() => void save()}
        />
      ) : null}
      {step === "saved" ? (
        <a href={buyingOrderUrl} className="pc-buy-btn">
          Open in Your buying
        </a>
      ) : skipHref ? (
        <Link href={skipHref} className="pc-buy-link">
          Continue without an account
        </Link>
      ) : null}
    </section>
  );

  return kind === "store" ? <div className="pc-buy pc-buy-embed">{card}</div> : card;
}
