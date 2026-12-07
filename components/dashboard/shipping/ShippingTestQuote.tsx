"use client";

import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CountrySelect } from "./CountrySelect";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { REST_OF_WORLD } from "@/lib/shipping/countries";
import { formatMoney, type ProfileRow } from "./shippingData";

type Option = { rateId: string; name: string; amount: number; estimatedDays: string | null; kind: string };
type Result =
  | { kind: "ok"; options: Option[]; freeShipping: { threshold: number; remaining: number } | null }
  | { kind: "none"; message: string }
  | { kind: "error"; message: string };

export function ShippingTestQuote({
  supabase,
  storeId,
  profiles,
  currency,
  storeCountry,
}: {
  supabase: SupabaseClient;
  storeId: string;
  profiles: ProfileRow[];
  currency: string;
  storeCountry: string | null;
}) {
  const [products, setProducts] = useState<{ id: string; name: string; product_variants: { id: string; sku: string | null; price: number }[] }[]>([]);
  const [productId, setProductId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [qty, setQty] = useState("1");
  const [country, setCountry] = useState(storeCountry || "");
  const [quoteCountries, setQuoteCountries] = useState<string[] | null>(null);
  const [postcode, setPostcode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  // The countries the store ships to, as the quote route sees them ("Rest of world" already expanded).
  const zoneKey = useMemo(() => JSON.stringify(profiles.map((p) => p.shipping_zones.map((z) => z.countries))), [profiles]);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/headless/stores/${storeId}/shipping-quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: [] }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (Array.isArray(d?.countries)) setQuoteCountries(d.countries);
        setCountry((cur) => cur || d?.dest?.country || "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storeId, zoneKey]);
  const fallback = useMemo(
    () => Array.from(new Set(profiles.flatMap((p) => p.shipping_zones.flatMap((z) => z.countries)))).filter((c) => c !== REST_OF_WORLD),
    [profiles]
  );
  const shipsTo = quoteCountries ?? fallback;

  useEffect(() => {
    supabase
      .from("products")
      .select("id, name, product_variants(id, sku, price)")
      .eq("store_id", storeId)
      .eq("active", true)
      .order("name")
      .limit(200)
      .then(({ data }) => {
        const rows = (data || []) as any[];
        setProducts(rows);
        if (rows[0]) setProductId((cur) => cur || rows[0].id);
      });
  }, [supabase, storeId]);

  const product = products.find((p) => p.id === productId);
  const variants = product?.product_variants ?? [];

  const run = async () => {
    if (!productId) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`/api/headless/stores/${storeId}/shipping-quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ productId, variantId: variantId || (variants[0]?.id ?? undefined), quantity: Math.max(1, Number(qty) || 1) }],
          dest: { country, postcode: postcode.trim() || null },
        }),
      });
      const data = await res.json();
      if (data?.ok && Array.isArray(data.options)) {
        setResult(data.options.length ? { kind: "ok", options: data.options, freeShipping: data.freeShipping ?? null } : { kind: "none", message: "No delivery options for this order." });
      } else if (data?.ok === false) {
        setResult({ kind: "none", message: data.message || "We don't ship to this address yet." });
      } else {
        setResult({ kind: "error", message: data?.error?.message || "The quote could not be calculated." });
      }
    } catch {
      setResult({ kind: "error", message: "The quote could not be calculated." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Test your shipping</CardTitle>
        <CardDescription>See what a shopper would be offered, using the same rules as checkout.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <Label>Product</Label>
            <Select
              value={productId}
              onValueChange={(v) => {
                setProductId(v);
                setVariantId("");
              }}
            >
              <SelectTrigger className="min-h-11" aria-label="Product">
                <SelectValue placeholder={products.length ? "Choose a product" : "No products yet"} />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {variants.length > 0 ? (
            <div className="min-w-0 space-y-2">
              <Label>Variant</Label>
              <Select value={variantId || variants[0].id} onValueChange={setVariantId}>
                <SelectTrigger className="min-h-11" aria-label="Variant">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {variants.map((v, i) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.sku || `Variant ${i + 1}`} · {formatMoney(currency, Number(v.price))}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="tq-qty">Quantity</Label>
              <Input id="tq-qty" type="number" min="1" max="99" className="min-h-11" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
          )}
          {variants.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="tq-qty2">Quantity</Label>
              <Input id="tq-qty2" type="number" min="1" max="99" className="min-h-11" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
          )}
          <div className="space-y-2">
            <Label>Country</Label>
            <CountrySelect value={country} onChange={setCountry} ariaLabel="Country" priority={shipsTo} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tq-pc">Postcode / ZIP</Label>
            <Input id="tq-pc" className="min-h-11" value={postcode} onChange={(e) => setPostcode(e.target.value)} placeholder="e.g. SW1A 1AA or 10001" />
          </div>
        </div>
        <Button className="min-h-11" onClick={run} disabled={!productId || !country || busy}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Get quote
        </Button>

        {result?.kind === "ok" && (
          <div className="space-y-2" aria-live="polite">
            {result.options.map((o) => (
              <div key={o.rateId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="break-words font-medium">{o.name}</p>
                  {o.estimatedDays && <p className="text-sm text-muted-foreground">{o.estimatedDays}</p>}
                </div>
                <p className="font-medium">{o.amount === 0 ? "Free" : formatMoney(currency, o.amount)}</p>
              </div>
            ))}
            {result.freeShipping && result.freeShipping.remaining > 0 && (
              <p className="text-sm text-muted-foreground">
                {formatMoney(currency, result.freeShipping.remaining)} more for free shipping (over {formatMoney(currency, result.freeShipping.threshold)}).
              </p>
            )}
          </div>
        )}
        {result?.kind === "none" && (
          <p className="rounded-lg border p-3 text-sm" aria-live="polite">
            {result.message}
          </p>
        )}
        {result?.kind === "error" && (
          <p className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive" aria-live="polite">
            {result.message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
