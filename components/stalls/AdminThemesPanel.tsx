"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminThemeRow } from "@/lib/stalls/themeCatalogAdmin";

type Tier = "199" | "299" | "499";
const TIERS: Tier[] = ["199", "299", "499"];
const SYMBOL: Record<string, string> = { GBP: "£", USD: "$", EUR: "€" };

interface ChangeRow {
  id: string;
  theme_code: string;
  action: string;
  admin_email: string | null;
  created_at: string;
  old_value: { price_tier?: string | null; included_in_plus?: boolean } | null;
  new_value: { price_tier?: string | null; included_in_plus?: boolean } | null;
}

function describe(v: ChangeRow["old_value"]): string {
  if (!v) return "default";
  return `${v.price_tier ? `${(Number(v.price_tier) / 100).toFixed(2)}` : "free"}${v.included_in_plus ? ", free on Plus" : ""}`;
}

function kindLabel(t: AdminThemeRow): string {
  if (t.kind === "starter") return "Starter (free)";
  if (t.kind === "pro_only") return "Pro only";
  return "Paid";
}

function ThemeCard({ theme, onSaved }: { theme: AdminThemeRow; onSaved: (msg: string) => void }) {
  const [tier, setTier] = useState<Tier>((theme.priceTier as Tier) || "299");
  const [plus, setPlus] = useState(theme.includedInPlus);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const dirty = tier !== theme.priceTier || plus !== theme.includedInPlus;

  async function save(body: Record<string, unknown>, done: string) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/stalls/themes/${encodeURIComponent(theme.code)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || "Could not save.");
      else onSaved(done);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const status = theme.sellable ? "Sellable" : theme.kind === "pro_only" ? "Not sellable" : "Free";
  const statusClass = theme.sellable
    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
    : theme.kind === "pro_only"
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : "border-slate-200 bg-slate-50 text-slate-700";

  return (
    <Card className="flex h-full flex-col overflow-hidden" data-theme-code={theme.code}>
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b bg-muted">
        {imgFailed ? (
          <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">No preview</div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/themes/${theme.code}/preview-thumb.webp`}
            alt={`${theme.name} theme preview`}
            loading="lazy"
            decoding="async"
            width={640}
            height={400}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top"
          />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4 text-sm">
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 text-base font-semibold leading-tight text-foreground">{theme.name}</h3>
            <span className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold ${statusClass}`}>{status}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {kindLabel(theme)}
            {theme.overridden ? " · price changed by admin" : ""}
          </p>
        </div>

        {theme.editable ? (
          <>
            <fieldset>
              <legend className="mb-2 text-xs font-medium text-muted-foreground">Price level (GBP)</legend>
              <div className="grid grid-cols-3 gap-1 rounded-md bg-muted p-1">
                {TIERS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={tier === t}
                    onClick={() => setTier(t)}
                    className={`min-h-[40px] rounded-sm text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ${
                      tier === t ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    £{(Number(t) / 100).toFixed(2)}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="flex min-h-[44px] items-center gap-3 rounded-md border px-3 text-sm text-foreground">
              <input type="checkbox" checked={plus} onChange={(e) => setPlus(e.target.checked)} className="h-4 w-4 shrink-0" />
              Free on Stall Plus (Pro always gets it free)
            </label>
          </>
        ) : (
          <p className="rounded-md border border-dashed bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{theme.lockedReason}</p>
        )}

        {theme.sellable ? (
          <ul className="divide-y rounded-md border text-xs" aria-label="Price per currency">
            {theme.prices.map((p) => (
              <li key={p.currency} className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="font-semibold text-foreground">
                  {p.currency}{" "}
                  <span className="font-normal text-muted-foreground">
                    {p.minor !== null ? `${SYMBOL[p.currency]}${(p.minor / 100).toFixed(2)}` : "Set in Stripe"}
                  </span>
                </span>
                <span className={`flex items-center gap-1 ${p.stripePriceConfigured ? "text-emerald-700" : "text-amber-700"}`}>
                  {p.stripePriceConfigured ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <AlertTriangle className="h-3.5 w-3.5" aria-hidden />}
                  {p.stripePriceConfigured ? "Stripe linked" : "Stripe missing"}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {error ? (
          <p role="alert" className="text-xs text-red-700">
            {error}
          </p>
        ) : null}

        {theme.editable ? (
          <div className="mt-auto flex gap-2 pt-1">
            <Button
              type="button"
              className="min-h-[44px] flex-1"
              disabled={!dirty || saving}
              onClick={() => void save({ priceTier: tier, includedInPlus: plus }, `${theme.name} saved.`)}
            >
              {saving ? "Saving..." : "Save"}
            </Button>
            {theme.overridden ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px]"
                disabled={saving}
                onClick={() => void save({ reset: true }, `${theme.name} back to default.`)}
              >
                Reset
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export function AdminThemesPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const [themes, setThemes] = useState<AdminThemeRow[]>([]);
  const [changes, setChanges] = useState<ChangeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/stalls/themes");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || "Could not load themes.");
      else {
        setError(null);
        setThemes(json.themes ?? []);
        setChanges(json.changes ?? []);
      }
    } catch {
      setError("Network error while loading themes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && themes.length === 0) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Loading themes">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[420px] w-full" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        {error}
      </div>
    );
  }

  const sellableCount = themes.filter((t) => t.sellable).length;

  return (
    <section className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Stall themes</CardTitle>
          <CardDescription>
            {themes.length} themes · {sellableCount} sellable. Starter themes are always free and Pro-only themes are never sold one-off. USD and EUR
            amounts are set in Stripe.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {themes.map((t) => (
              <ThemeCard
                key={`${t.code}:${t.priceTier}:${t.includedInPlus}`}
                theme={t}
                onSaved={(msg) => {
                  onNotice(msg);
                  void load();
                }}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Recent theme changes</CardTitle>
        </CardHeader>
        <CardContent>
          {changes.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No theme changes yet.</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {changes.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-xs text-muted-foreground">
                  <strong className="text-foreground">{c.theme_code}</strong>
                  <span>
                    {c.action === "reset" ? "reset" : "updated"} · {describe(c.old_value)} to {describe(c.new_value)}
                  </span>
                  <span className="ml-auto">
                    {c.admin_email || "Admin"} · {new Date(c.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
