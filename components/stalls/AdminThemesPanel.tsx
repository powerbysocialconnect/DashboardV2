"use client";

import { useCallback, useEffect, useState } from "react";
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

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm" data-theme-code={theme.code}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-base text-slate-900">{theme.name}</strong>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            theme.sellable ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-slate-50 text-slate-700"
          }`}
        >
          {theme.sellable ? "Sellable" : theme.kind === "pro_only" ? "Not sellable" : "Free"}
        </span>
      </div>
      <p className="text-xs text-slate-600">
        {kindLabel(theme)}
        {theme.overridden ? " · price changed by admin" : ""}
      </p>

      {theme.editable ? (
        <>
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-slate-700">Price level (GBP)</legend>
            <div className="grid grid-cols-3 gap-2">
              {TIERS.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tier === t}
                  onClick={() => setTier(t)}
                  className={`min-h-[44px] rounded-xl border text-base font-semibold ${
                    tier === t ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  £{(Number(t) / 100).toFixed(2)}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="flex min-h-[44px] items-center gap-3 text-sm text-slate-800">
            <input type="checkbox" checked={plus} onChange={(e) => setPlus(e.target.checked)} className="h-5 w-5" />
            Free on Stall Plus (Pro always gets it free)
          </label>
        </>
      ) : (
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">{theme.lockedReason}</p>
      )}

      {theme.sellable ? (
        <ul className="space-y-1 text-xs text-slate-700" aria-label="Price per currency">
          {theme.prices.map((p) => (
            <li key={p.currency} className="flex justify-between gap-2">
              <span className="font-semibold">{p.currency}</span>
              <span>
                {p.minor !== null ? `${SYMBOL[p.currency]}${(p.minor / 100).toFixed(2)}` : "Set in Stripe"}
                {" · "}
                {p.stripePriceConfigured ? "Stripe price linked" : "Stripe price missing"}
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
        <div className="mt-auto flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={() => void save({ priceTier: tier, includedInPlus: plus }, `${theme.name} saved.`)}
            className="min-h-[44px] flex-1 rounded-full bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-40"
          >
            {saving ? "Saving..." : "Save"}
          </button>
          {theme.overridden ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void save({ reset: true }, `${theme.name} back to default.`)}
              className="min-h-[44px] rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800"
            >
              Reset
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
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

  if (loading && themes.length === 0) return <p className="text-sm text-slate-500">Loading themes...</p>;
  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        {error}
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <p className="text-sm text-slate-600">
        Theme prices for Stalls. Starter themes are always free and Pro-only themes are never sold one-off. USD and EUR amounts are set in Stripe.
      </p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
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
      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
        <h2 className="text-sm font-semibold text-slate-900">Recent theme changes</h2>
        {changes.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">No theme changes yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {changes.map((c) => (
              <li key={c.id} className="py-2 text-xs text-slate-700">
                <strong className="text-slate-900">{c.theme_code}</strong> · {c.action === "reset" ? "reset" : "updated"} · {describe(c.old_value)} to{" "}
                {describe(c.new_value)} · {c.admin_email || "Admin"} · {new Date(c.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
