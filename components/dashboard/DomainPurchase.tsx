"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, CreditCard, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DOMAIN_PRICE_GBP, parsePurchasableDomain, type DomainOffer } from "@/lib/domains/purchase";

export function DomainPurchase({
  storeId,
  offer,
  billingUrl,
  onSent,
}: {
  storeId: string;
  offer: DomainOffer;
  billingUrl: string;
  onSent: () => void | Promise<void>;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (offer.state === "requested") {
    return (
      <div role="status" className="flex items-start gap-3 rounded-lg border p-4">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
        <div className="min-w-0 space-y-1">
          <p className="break-words text-sm font-semibold">
            {offer.domain ? `We have your request for ${offer.domain}` : "We have your domain request"}
          </p>
          <p className="text-sm text-muted-foreground">
            We register it and connect it to your store. If the name is taken, we will ask you for another one in{" "}
            <Link href="/dashboard/messages" className="font-medium text-foreground underline underline-offset-4">
              Project Messages
            </Link>
            .
          </p>
        </div>
      </div>
    );
  }

  if (offer.state === "needs_plan") {
    return (
      <div className="flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Getting a domain from us needs a paid monthly or yearly plan on your account.
        </p>
        <Button asChild size="sm" variant="outline" className="shrink-0">
          <Link href={billingUrl}>View plans</Link>
        </Button>
      </div>
    );
  }

  const paysNow = offer.state === "buy";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parsePurchasableDomain(name);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/dashboard/domains/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, domain: parsed.domain }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
      } else if (data.url) {
        window.location.assign(data.url);
        return; // stay busy while the browser leaves for Stripe
      } else {
        toast.success(`Sent. We will register ${parsed.domain} for you.`);
        await onSent();
      }
    } catch {
      setError("Network error. Please try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3 rounded-lg border p-4">
      {offer.state === "awaiting_name" && (
        <p className="text-sm font-semibold">Payment received. Which domain would you like?</p>
      )}
      {offer.state === "check_plan" && (
        <p className="text-sm font-semibold">
          Tell us the name. We will check whether your plan includes it before anything is charged.
        </p>
      )}
      {offer.state === "included" && (
        <p className="text-sm font-semibold">Your yearly plan includes your first year of a domain, free.</p>
      )}
      <Label htmlFor="purchase-domain-input">Domain you want</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="purchase-domain-input"
          placeholder="yourbrand.co.uk"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby="purchase-domain-help"
        />
        <Button type="submit" className="gap-2" disabled={busy || !name.trim()}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : paysNow ? (
            <CreditCard className="h-4 w-4" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          {paysNow ? `Continue to payment, £${DOMAIN_PRICE_GBP}` : "Send domain name"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <p id="purchase-domain-help" className="text-xs text-muted-foreground">
        {paysNow ? `£${DOMAIN_PRICE_GBP} covers the first year, paid securely with Stripe. ` : ""}
        Choose a .com, .co.uk or .uk. We register it and connect it for you. If the name is taken, we will ask you for
        another one.
      </p>
    </form>
  );
}
