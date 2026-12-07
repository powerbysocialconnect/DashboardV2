"use client";

import { useEffect, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { loadActiveThemeConfig } from "@/components/dashboard/products/productTabsData";
import { resolveCartDrawerConfig } from "@/lib/themes/storefrontConfig";
import { orderNotesEnabled } from "@/lib/orders/orderNote";

/**
 * Shopify-style "Enable order notes": shoppers can leave delivery instructions or a gift note
 * in the cart. Until the owner chooses, the theme's default applies (stores.order_notes_enabled NULL).
 */
export function OrderNotesCard({ storeId }: { storeId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [stored, setStored] = useState<boolean | null>(null);
  const [themeDefault, setThemeDefault] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const [{ data }, theme] = await Promise.all([
        supabase.from("stores").select("order_notes_enabled").eq("id", storeId).maybeSingle(),
        loadActiveThemeConfig(supabase, storeId),
      ]);
      if (cancelled) return;
      setStored(typeof data?.order_notes_enabled === "boolean" ? data.order_notes_enabled : null);
      setThemeDefault(resolveCartDrawerConfig(theme.themeDef, theme.settings).orderNoteEnabled !== false);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  const enabled = orderNotesEnabled(stored, themeDefault);

  const save = async (next: boolean) => {
    const previous = stored;
    setStored(next);
    setSaving(true);
    const { error } = await createClient().from("stores").update({ order_notes_enabled: next }).eq("id", storeId);
    setSaving(false);
    if (error) {
      setStored(previous);
      toast.error("Couldn't save order notes. Please try again.");
      return;
    }
    toast.success(next ? "Order notes turned on" : "Order notes turned off");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquareText className="h-5 w-5" />
          Order notes
        </CardTitle>
        <CardDescription>Let customers add delivery instructions or a gift note in the cart.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex min-h-11 items-center justify-between gap-4">
          <div>
            <Label htmlFor="order-notes-enabled" className="text-sm font-medium">
              Show an order note box in the cart
            </Label>
            <p className="text-xs text-muted-foreground">
              {stored === null && !loading
                ? `Following your theme (${themeDefault ? "on" : "off"}). Notes show on the order page and in your new-order email.`
                : "Notes show on the order page and in your new-order email."}
            </p>
          </div>
          <Switch
            id="order-notes-enabled"
            checked={enabled}
            disabled={loading || saving}
            onCheckedChange={(v) => save(v === true)}
          />
        </div>
      </CardContent>
    </Card>
  );
}
