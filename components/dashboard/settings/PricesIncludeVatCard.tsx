"use client";

import { useEffect, useState } from "react";
import { ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

/**
 * "My prices include VAT": off for every store until the owner turns it on.
 * It only changes the words shoppers read at the cart and checkout, never a price or total.
 * Saved on the server (owner or admin only) in the store's branding data.
 */
export function PricesIncludeVatCard({ storeId }: { storeId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/dashboard/stores/${storeId}/brand`);
        const body = res.ok ? await res.json() : null;
        if (!cancelled) setEnabled(body?.pricesIncludeVat === true);
      } catch {
        // Stays off; the owner can still turn it on.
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
        body: JSON.stringify({ pricesIncludeVat: next }),
      });
      if (!res.ok) throw new Error("save failed");
      toast.success(next ? "Your store now says prices include VAT" : "VAT wording is hidden from shoppers");
    } catch {
      setEnabled(previous);
      toast.error("Couldn't save this. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ReceiptText className="h-5 w-5" />
          VAT
        </CardTitle>
        <CardDescription>Choose whether your cart and checkout mention VAT.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex min-h-11 items-center justify-between gap-4">
          <div>
            <Label htmlFor="prices-include-vat" className="text-sm font-medium">
              My prices include VAT
            </Label>
            <p className="text-xs text-muted-foreground">Only turn this on if you are VAT registered.</p>
          </div>
          <Switch
            id="prices-include-vat"
            checked={enabled}
            disabled={loading || saving}
            onCheckedChange={(v) => save(v === true)}
          />
        </div>
      </CardContent>
    </Card>
  );
}
