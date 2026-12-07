"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ui } from "@/components/dashboard/dashboard-shell";
import RichTextField from "@/components/dashboard/RichTextField";
import { resolveProductTabs } from "@/lib/products/resolveTabs";
import {
  loadStoreTabs,
  newCustomTabKey,
  toOverrides,
  type ProductTabChoice,
  type ProductTabsState,
  type StoreTabRow,
  type TabMode,
} from "./productTabsData";

const MODES: { mode: TabMode; label: string }[] = [
  { mode: "default", label: "Use store default" },
  { mode: "custom", label: "Change for this product" },
  { mode: "hidden", label: "Hide on this product" },
];

/**
 * Product tabs on Add/Edit product. Controlled: the page saves with saveProductTabs() so the
 * same flow works before the product exists. `onStoreTabs` reports the enabled store tab keys.
 */
export function ProductTabsCard({
  supabase,
  storeId,
  value,
  onChange,
  onStoreTabs,
}: {
  supabase: SupabaseClient;
  storeId: string;
  value: ProductTabsState;
  onChange: (next: ProductTabsState) => void;
  onStoreTabs?: (enabledKeys: string[]) => void;
}) {
  const [storeTabs, setStoreTabs] = useState<StoreTabRow[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    loadStoreTabs(supabase, storeId)
      .then((tabs) => {
        setStoreTabs(tabs);
        onStoreTabs?.(tabs.filter((t) => t.enabled).map((t) => t.key));
      })
      .catch(() => setLoadError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  const enabled = useMemo(() => (storeTabs || []).filter((t) => t.enabled), [storeTabs]);
  const preview = useMemo(
    () => resolveProductTabs(enabled, toOverrides(value, enabled.map((t) => t.key))),
    [enabled, value]
  );

  const choiceFor = (key: string): ProductTabChoice => value.choices[key] || { mode: "default", title: "", body: "" };
  const setChoice = (key: string, patch: Partial<ProductTabChoice>) =>
    onChange({ ...value, choices: { ...value.choices, [key]: { ...choiceFor(key), ...patch } } });
  const setCustom = (key: string, patch: Partial<{ title: string; body: string }>) =>
    onChange({ ...value, customs: value.customs.map((t) => (t.key === key ? { ...t, ...patch } : t)) });

  return (
    <Card>
      <CardHeader>
        <CardTitle className={ui.subheading}>Product tabs</CardTitle>
        <CardDescription>
          Tabs like Materials or Size &amp; fit come from your{" "}
          <Link href="/dashboard/settings/product-tabs" className="underline underline-offset-2">
            store defaults
          </Link>
          . Change or hide them for this product, or add one just for it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadError && <p className="text-sm text-destructive">Could not load your store tabs.</p>}
        {storeTabs === null && !loadError && <p className="text-sm text-muted-foreground">Loading tabs…</p>}

        {enabled.map((tab) => {
          const c = choiceFor(tab.key);
          return (
            <fieldset key={tab.key} className="space-y-3 rounded-lg border p-3">
              <legend className="px-1 text-sm font-medium">{tab.title}</legend>
              <div className="flex flex-wrap gap-x-4">
                {MODES.map((m) => (
                  <label key={m.mode} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={`tab-mode-${tab.key}`}
                      className="h-5 w-5"
                      checked={c.mode === m.mode}
                      onChange={() => setChoice(tab.key, { mode: m.mode })}
                    />
                    {m.label}
                  </label>
                ))}
              </div>
              {c.mode === "custom" && (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor={`tab-title-${tab.key}`}>Title</Label>
                    <Input
                      id={`tab-title-${tab.key}`}
                      className="min-h-11"
                      maxLength={60}
                      placeholder={tab.title}
                      value={c.title}
                      onChange={(e) => setChoice(tab.key, { title: e.target.value })}
                    />
                  </div>
                  <RichTextField
                    label="Content"
                    id={`tab-body-${tab.key}`}
                    storeId={storeId}
                    value={c.body}
                    onChange={(html) => setChoice(tab.key, { body: html })}
                    placeholder="Leave empty to keep the store text"
                  />
                </div>
              )}
            </fieldset>
          );
        })}

        {value.customs.map((t) => (
          <div key={t.key} className="space-y-3 rounded-lg border border-dashed p-3">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1 space-y-2">
                <Label htmlFor={`tab-title-${t.key}`}>Tab title (this product only)</Label>
                <Input
                  id={`tab-title-${t.key}`}
                  className="min-h-11"
                  maxLength={60}
                  placeholder="e.g. Care"
                  value={t.title}
                  onChange={(e) => setCustom(t.key, { title: e.target.value })}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11 shrink-0 text-destructive"
                aria-label={`Remove tab ${t.title || ""}`.trim()}
                onClick={() => onChange({ ...value, customs: value.customs.filter((x) => x.key !== t.key) })}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <RichTextField
              label="Content"
              id={`tab-body-${t.key}`}
              storeId={storeId}
              value={t.body}
              onChange={(html) => setCustom(t.key, { body: html })}
            />
          </div>
        ))}

        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => onChange({ ...value, customs: [...value.customs, { key: newCustomTabKey(), title: "", body: "" }] })}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add a tab for this product
        </Button>

        <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
          <p className="text-sm font-medium">Shoppers see</p>
          {preview.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tabs. Tabs without content are skipped.</p>
          ) : (
            preview.map((t) => (
              <details key={t.key} className="rounded-md border bg-background">
                <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">{t.title}</summary>
                {/* html comes from resolveProductTabs, which sanitises it. */}
                <div className="prose prose-sm max-w-none break-words px-3 pb-3" dangerouslySetInnerHTML={{ __html: t.html }} />
              </details>
            ))
          )}
          <p className="text-xs text-muted-foreground">Your theme shows these as tabs or an accordion.</p>
        </div>
      </CardContent>
    </Card>
  );
}
