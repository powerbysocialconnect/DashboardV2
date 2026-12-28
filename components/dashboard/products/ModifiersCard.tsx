"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ui } from "@/components/dashboard/dashboard-shell";
import ProductModifiers, { type ModifierValues } from "@/components/themes/shared/ProductModifiers";
import { resolveModifiers, type ModifierKind, type ProductModifier } from "@/lib/commerce/modifiers";
import { claimSampleProduct } from "@/lib/commerce/demoGuard";
import { SortableList } from "./SortableList";

export const MODIFIER_KIND_LABELS: Record<ModifierKind, string> = {
  text: "Short text",
  textarea: "Long text",
  checkbox: "Checkbox",
  select: "Dropdown",
};

const MODIFIER_COLUMNS = "id, kind, label, help_text, required, max_length, price_delta, options, position";

export function formatMoney(amount: number, currency: string) {
  try {
    const locale = typeof navigator !== "undefined" ? navigator.language : undefined;
    return new Intl.NumberFormat(locale, { style: "currency", currency: (currency || "USD").toUpperCase() }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

interface Draft {
  kind: ModifierKind;
  label: string;
  help_text: string;
  required: boolean;
  max_length: string;
  price_delta: string;
  options: { label: string; price_delta: string }[];
}

const EMPTY_DRAFT: Draft = { kind: "text", label: "", help_text: "", required: false, max_length: "100", price_delta: "", options: [] };

function toDraft(m: ProductModifier): Draft {
  return {
    kind: m.kind,
    label: m.label,
    help_text: m.help_text || "",
    required: m.required,
    max_length: String(m.max_length ?? 100),
    price_delta: m.price_delta ? String(m.price_delta) : "",
    options: (m.options || []).map((o) => ({ label: o.label, price_delta: o.price_delta ? String(o.price_delta) : "" })),
  };
}

const money = (s: string) => (s.trim() === "" ? 0 : Number(s));

/** Validated row for product_modifiers, or an error. Mirrors the table's CHECK constraints. */
export function draftToRow(d: Draft): { ok: true; row: Omit<ProductModifier, "id" | "position"> } | { ok: false; error: string } {
  const label = d.label.trim();
  if (!label || label.length > 80) return { ok: false, error: "Enter a name of up to 80 characters." };
  if (d.help_text.length > 200) return { ok: false, error: "Keep the help text to 200 characters or fewer." };
  const price = money(d.price_delta);
  if (!Number.isFinite(price) || price < 0) return { ok: false, error: "Enter a price of 0 or more." };
  const maxLength = d.kind === "text" || d.kind === "textarea" ? Number(d.max_length) : 100;
  if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 500) return { ok: false, error: "Max length must be between 1 and 500." };
  let options: { label: string; price_delta?: number | null }[] = [];
  if (d.kind === "select") {
    options = d.options.map((o) => ({ label: o.label.trim(), price_delta: o.price_delta.trim() === "" ? null : Number(o.price_delta) }));
    if (options.length === 0) return { ok: false, error: "Add at least one choice." };
    if (options.length > 30) return { ok: false, error: "Use 30 choices or fewer." };
    if (options.some((o) => !o.label)) return { ok: false, error: "Give every choice a name." };
    if (new Set(options.map((o) => o.label.toLowerCase())).size !== options.length) return { ok: false, error: "Choices must have different names." };
    if (options.some((o) => o.price_delta !== null && (!Number.isFinite(o.price_delta) || (o.price_delta as number) < 0))) {
      return { ok: false, error: "Choice prices must be 0 or more." };
    }
  }
  return {
    ok: true,
    row: {
      kind: d.kind,
      label,
      help_text: d.help_text.trim() || null,
      required: d.required,
      max_length: maxLength,
      price_delta: Math.round(price * 100) / 100,
      options,
    },
  };
}

function priceSummary(m: ProductModifier, currency: string) {
  if (m.kind === "select") {
    const priced = (m.options || []).filter((o) => Number(o.price_delta) > 0).length;
    return `${m.options.length} choice${m.options.length === 1 ? "" : "s"}${priced ? `, ${priced} priced` : ""}`;
  }
  const extra = Number(m.price_delta) > 0 ? `+${formatMoney(Number(m.price_delta), currency)}` : "Free";
  return m.kind === "checkbox" ? extra : `${extra} · up to ${m.max_length} characters`;
}

/** Insert drafts made on the Add product page once the product exists. */
export async function saveDraftModifiers(supabase: SupabaseClient, productId: string, drafts: ProductModifier[]) {
  if (!drafts.length) return { error: null };
  const { error } = await supabase.from("product_modifiers").insert(
    drafts.map((m, i) => ({
      product_id: productId,
      kind: m.kind,
      label: m.label,
      help_text: m.help_text ?? null,
      required: m.required,
      max_length: m.max_length,
      price_delta: m.price_delta,
      options: m.options,
      position: i,
    }))
  );
  return { error };
}

const PREVIEW_VARS = {
  "--pc-radius": "0.5rem",
  "--pc-border": "hsl(var(--border))",
  "--pc-surface": "hsl(var(--background))",
  "--pc-text": "hsl(var(--foreground))",
  "--pc-muted": "hsl(var(--muted-foreground))",
  "--pc-accent": "hsl(var(--primary))",
} as CSSProperties;

/**
 * "Add-ons" card. With a productId it writes straight to product_modifiers; without one
 * (Add product page) it keeps drafts in `drafts`/`onDraftsChange` for saveDraftModifiers().
 */
export function ModifiersCard({
  supabase,
  productId,
  currency,
  basePrice,
  drafts,
  onDraftsChange,
}: {
  supabase: SupabaseClient;
  productId?: string;
  currency: string;
  basePrice: number | null;
  drafts?: ProductModifier[];
  onDraftsChange?: (next: ProductModifier[]) => void;
}) {
  const live = Boolean(productId);
  const [rows, setRows] = useState<ProductModifier[]>([]);
  const [loading, setLoading] = useState(live);
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ProductModifier | null>(null);
  const [preview, setPreview] = useState<ModifierValues>({});

  const list = live ? rows : drafts || [];
  const setList = (next: ProductModifier[]) => (live ? setRows(next) : onDraftsChange?.(next));

  const reload = async () => {
    if (!productId) return;
    const { data, error } = await supabase.from("product_modifiers").select(MODIFIER_COLUMNS).eq("product_id", productId).order("position");
    if (error) toast.error("Could not load add-ons");
    setRows((data as ProductModifier[]) || []);
    setLoading(false);
  };
  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  /** An add-on on a sample makes it the owner's own product. False when the plan has no room for it. */
  const claim = async () => {
    const { error } = await claimSampleProduct(supabase, productId!);
    if (error) toast.error(error);
    return !error;
  };

  const save = async () => {
    if (!editing) return;
    const parsed = draftToRow(editing.draft);
    if (!parsed.ok) {
      toast.error(parsed.error);
      return;
    }
    if (!live) {
      const next = editing.id
        ? list.map((m) => (m.id === editing.id ? { ...m, ...parsed.row } : m))
        : [...list, { ...parsed.row, id: `draft-${Date.now()}`, position: list.length }];
      setList(next);
      setEditing(null);
      return;
    }
    setSaving(true);
    if (!(await claim())) {
      setSaving(false);
      return;
    }
    const { error } = editing.id
      ? await supabase.from("product_modifiers").update(parsed.row).eq("id", editing.id)
      : await supabase.from("product_modifiers").insert({ ...parsed.row, product_id: productId, position: list.length ? Math.max(...list.map((m) => m.position ?? 0)) + 1 : 0 });
    setSaving(false);
    if (error) {
      toast.error("Could not save the add-on");
      return;
    }
    toast.success(editing.id ? "Add-on updated" : "Add-on added");
    setEditing(null);
    reload();
  };

  const remove = async (m: ProductModifier) => {
    setConfirmDelete(null);
    if (!live) {
      setList(list.filter((x) => x.id !== m.id));
      return;
    }
    if (!(await claim())) return;
    const { error } = await supabase.from("product_modifiers").delete().eq("id", m.id);
    if (error) {
      toast.error("Could not delete the add-on");
      return;
    }
    toast.success("Add-on deleted");
    reload();
  };

  const reorder = async (next: ProductModifier[]) => {
    const positioned = next.map((m, i) => ({ ...m, position: i }));
    setList(positioned);
    if (!live) return;
    const changed = positioned.filter((m) => list.find((x) => x.id === m.id)?.position !== m.position);
    if (changed.length > 0 && !(await claim())) {
      reload();
      return;
    }
    const results = await Promise.all(changed.map((m) => supabase.from("product_modifiers").update({ position: m.position }).eq("id", m.id)));
    if (results.some((r) => r.error)) {
      toast.error("Could not save the new order");
      reload();
    }
  };

  const resolved = useMemo(
    () =>
      resolveModifiers(
        list,
        Object.entries(preview)
          .filter(([id, v]) => list.some((m) => m.id === id) && v !== "" && v !== false)
          .map(([id, value]) => ({ id, value }))
      ),
    [list, preview]
  );

  const d = editing?.draft;
  const setDraft = (patch: Partial<Draft>) => setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e));

  return (
    <Card>
      <CardHeader>
        <CardTitle className={ui.subheading}>Add-ons</CardTitle>
        <CardDescription>Extra choices shoppers can make, like a monogram or gift wrap. They don&apos;t create variants or track stock.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading add-ons
          </p>
        ) : list.length === 0 ? (
          <p className="text-sm text-muted-foreground">No add-ons yet.</p>
        ) : (
          <SortableList
            items={list}
            getKey={(m) => m.id}
            label={(m) => `Move ${m.label}`}
            onReorder={reorder}
            renderItem={(m, _i, handle) => (
              <div className="flex items-center gap-2 rounded-lg border p-2">
                {handle}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 break-words font-medium">
                    {m.label}
                    <Badge variant="outline">{MODIFIER_KIND_LABELS[m.kind]}</Badge>
                    {m.required && <Badge variant="secondary">Required</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">{priceSummary(m, currency)}</p>
                </div>
                <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Edit ${m.label}`} onClick={() => setEditing({ id: m.id, draft: toDraft(m) })}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="h-11 w-11 text-destructive" aria-label={`Delete ${m.label}`} onClick={() => setConfirmDelete(m)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            )}
          />
        )}

        <Button type="button" variant="outline" className="min-h-11" onClick={() => setEditing({ id: null, draft: EMPTY_DRAFT })}>
          <Plus className="mr-2 h-4 w-4" />
          Add an add-on
        </Button>

        {list.length > 0 && (
          <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
            <p className="text-sm font-medium">Preview</p>
            <div style={PREVIEW_VARS}>
              <ProductModifiers modifiers={list} values={preview} onChange={setPreview} currency={currency} />
            </div>
            <p className="text-sm" aria-live="polite">
              {resolved.ok ? (
                <>
                  Add-ons: <span className="font-medium">+{formatMoney(resolved.total, currency)}</span>
                  {basePrice !== null && (
                    <span className="text-muted-foreground"> · price with add-ons {formatMoney(basePrice + resolved.total, currency)}</span>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">{resolved.message}</span>
              )}
            </p>
          </div>
        )}
      </CardContent>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit add-on" : "Add an add-on"}</DialogTitle>
            <DialogDescription>Shoppers see this on the product page. Checkout charges the price from here.</DialogDescription>
          </DialogHeader>
          {d && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="mod-kind">Type</Label>
                <Select value={d.kind} onValueChange={(k) => setDraft({ kind: k as ModifierKind, options: k === "select" && d.options.length === 0 ? [{ label: "", price_delta: "" }] : d.options })}>
                  <SelectTrigger id="mod-kind" className="min-h-11" aria-label="Type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(MODIFIER_KIND_LABELS) as ModifierKind[]).map((k) => (
                      <SelectItem key={k} value={k}>
                        {MODIFIER_KIND_LABELS[k]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="mod-label">Name shoppers see</Label>
                <Input id="mod-label" className="min-h-11" maxLength={80} placeholder="e.g. Monogram" value={d.label} onChange={(e) => setDraft({ label: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mod-help">Help text (optional)</Label>
                <Input id="mod-help" className="min-h-11" maxLength={200} placeholder="e.g. Up to 3 letters" value={d.help_text} onChange={(e) => setDraft({ help_text: e.target.value })} />
              </div>
              {(d.kind === "text" || d.kind === "textarea") && (
                <div className="space-y-2">
                  <Label htmlFor="mod-max">Max length (characters)</Label>
                  <Input id="mod-max" type="number" min="1" max="500" step="1" className="min-h-11" value={d.max_length} onChange={(e) => setDraft({ max_length: e.target.value })} />
                </div>
              )}
              {d.kind !== "select" ? (
                <div className="space-y-2">
                  <Label htmlFor="mod-price">Price ({currency})</Label>
                  <Input id="mod-price" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" className="min-h-11" value={d.price_delta} onChange={(e) => setDraft({ price_delta: e.target.value })} />
                  <p className="text-xs text-muted-foreground">Added once per item when the shopper fills this in. Leave empty for free.</p>
                </div>
              ) : (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Choices</legend>
                  {d.options.map((o, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        aria-label={`Choice ${i + 1} name`}
                        placeholder="e.g. Red ribbon"
                        className="min-h-11 min-w-0 flex-1"
                        value={o.label}
                        onChange={(e) => setDraft({ options: d.options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                      />
                      <Input
                        aria-label={`Choice ${i + 1} price`}
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        placeholder={`+ ${currency}`}
                        className="min-h-11 w-28"
                        value={o.price_delta}
                        onChange={(e) => setDraft({ options: d.options.map((x, j) => (j === i ? { ...x, price_delta: e.target.value } : x)) })}
                      />
                      <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Remove choice ${i + 1}`} onClick={() => setDraft({ options: d.options.filter((_, j) => j !== i) })}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button type="button" variant="outline" className="min-h-11" disabled={d.options.length >= 30} onClick={() => setDraft({ options: [...d.options, { label: "", price_delta: "" }] })}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add a choice
                  </Button>
                  <p className="text-xs text-muted-foreground">Leave a choice&apos;s price empty for free.</p>
                </fieldset>
              )}
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={d.required} onChange={(e) => setDraft({ required: e.target.checked })} />
                Shoppers must fill this in
              </label>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="button" className="min-h-11" onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save add-on
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent className="w-[calc(100%-2rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {confirmDelete?.label}?</AlertDialogTitle>
            <AlertDialogDescription>Shoppers won&apos;t see it any more. Past orders keep what was chosen.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => confirmDelete && remove(confirmDelete)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
