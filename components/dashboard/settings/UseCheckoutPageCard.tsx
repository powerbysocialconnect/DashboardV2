"use client";

import { useEffect, useState } from "react";
import { Lock, PanelsTopLeft } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

/**
 * "Use a checkout page before Stripe": off for every store until a Pro or Custom owner turns it on.
 * Everyone else pays straight from the bag. The switch is shown locked on other plans, and the
 * server refuses to save it there too, so the lock cannot be bypassed.
 */
export function UseCheckoutPageCard({ storeId }: { storeId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [available, setAvailable] = useState(false);
  const [planNeeded, setPlanNeeded] = useState("Pro");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/dashboard/stores/${storeId}/brand`);
        const body = res.ok ? await res.json() : null;
        if (!cancelled && body) {
          setAvailable(body.checkoutPageAvailable === true);
          setEnabled(body.useCheckoutPage === true);
          if (typeof body.checkoutPagePlanNeeded === "string") setPlanNeeded(body.checkoutPagePlanNeeded);
        }
      } catch {
        // Stays locked and off.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  const save = async (next: boolean) => {
    const previous = enabled;
    setEnabled(next);
    setSaving(true);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/brand`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useCheckoutPage: next }),
      });
      if (!res.ok) throw new Error("save failed");
      toast.success(next ? "Shoppers now see your checkout page before Stripe" : "Shoppers now go straight to Stripe");
    } catch {
      setEnabled(previous);
      toast.error("Couldn't save this. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const locked = !loading && !available;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PanelsTopLeft className="h-5 w-5" />
          Checkout page
        </CardTitle>
        <CardDescription>
          By default shoppers go from the bag straight to Stripe, which asks for their delivery details.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex min-h-11 items-center justify-between gap-4">
          <div>
            <Label htmlFor="use-checkout-page" className="text-sm font-medium">
              Use a checkout page before Stripe
            </Label>
            <p className="text-xs text-muted-foreground" data-testid="checkout-page-hint">
              {locked ? (
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Available on the {planNeeded} plan and higher.
                </span>
              ) : (
                "Adds your own checkout step before the payment."
              )}
            </p>
          </div>
          <Switch
            id="use-checkout-page"
            checked={enabled && !locked}
            disabled={loading || saving || locked}
            onCheckedChange={(v) => save(v === true)}
          />
        </div>
      </CardContent>
    </Card>
  );
}
