"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle, Image as ImageIcon, Plus, Trash2, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { applyBulkVariantEdit, type BulkVariantAction } from "@/lib/commerce/bulkVariantEdit";
import { variantKey } from "@/lib/commerce/variantMatrix";
import { SortableList } from "./SortableList";
import {
  droppedRowsWithData,
  loadStoreAttributes,
  missingOptions,
  newGroupKey,
  NEW_VARIANT_DEFAULTS,
  renameGroup,
  replanRows,
  VARIANT_LIMIT_MESSAGE,
  type StoreAttribute,
  type VariantGridRow,
  type VariantGroup,
  type VariantsState,
} from "./variantsData";

/** Number field that keeps what the merchant is typing ("12.") and reports a number or null. */
function NumberInput({
  value,
  onChange,
  step = "0.01",
  placeholder,
  ariaLabel,
  className,
}: {
  value: number | null | undefined;
  onChange: (n: number | null) => void;
  step?: string;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
}) {
  const show = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
  const [text, setText] = useState(show(value));
  const [prevValue, setPrevValue] = useState(value);
  // Sync when the value changes from outside (bulk edit), without clobbering "12." while typing.
  if (value !== prevValue) {
    setPrevValue(value);
    const parsed = text.trim() === "" ? null : Number(text);
    if (parsed !== (value ?? null)) setText(show(value));
  }
  return (
    <Input
      type="number"
      inputMode="decimal"
      min="0"
      step={step}
      aria-label={ariaLabel}
      placeholder={placeholder}
      className={className ?? "min-h-11 min-w-0"}
      value={text}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        if (t.trim() === "") onChange(null);
        else if (Number.isFinite(Number(t))) onChange(Number(t));
      }}
    />
  );
}

/** Option name: applied on blur or Enter, so typing doesn't re-plan the grid on every key. */
function OptionNameInput({ name, onCommit }: { name: string; onCommit: (next: string) => boolean }) {
  const [text, setText] = useState(name);
  const [prevName, setPrevName] = useState(name);
  const [error, setError] = useState<string | null>(null);
  if (name !== prevName) {
    setPrevName(name);
    setText(name);
  }
  const commit = () => {
    if (text === name) return setError(null);
    // Clearing a named option would drop it from every variant; keep the old name instead.
    if (!text.trim() && name.trim()) {
      setText(name);
      return setError("An option needs a name. Use the bin to remove it.");
    }
    if (onCommit(text)) return setError(null);
    setError(`Another option is already called ${text.trim()}.`);
    setText(name);
  };
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <Input
        aria-label="Option name"
        placeholder="Option name, e.g. Size"
        className="min-h-11 min-w-0"
        value={text}
        aria-invalid={Boolean(error)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
        }}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

type BulkKind = BulkVariantAction["kind"] | "activate" | "deactivate";

const BULK_ACTIONS: { kind: BulkKind; label: string; needsValue: boolean }[] = [
  { kind: "set_price", label: "Set price", needsValue: true },
  { kind: "adjust_price_percent", label: "Change price by %", needsValue: true },
  { kind: "set_sale_price", label: "Set sale price", needsValue: true },
  { kind: "clear_sale_price", label: "Clear sale price", needsValue: false },
  { kind: "set_stock", label: "Set stock", needsValue: true },
  { kind: "adjust_stock", label: "Add to stock (use - to remove)", needsValue: true },
  { kind: "activate", label: "Turn on", needsValue: false },
  { kind: "deactivate", label: "Turn off", needsValue: false },
];

function toBulkAction(kind: BulkKind, value: number): BulkVariantAction {
  if (kind === "activate") return { kind: "set_active", value: true };
  if (kind === "deactivate") return { kind: "set_active", value: false };
  if (kind === "clear_sale_price") return { kind };
  if (kind === "set_active") return { kind, value: true };
  return { kind, value } as BulkVariantAction;
}

const comboLabel = (row: VariantGridRow, groups: VariantGroup[]) => {
  const values = groups.map((g) => row.options[g.name.trim()]).filter(Boolean);
  const label = (values.length ? values : Object.values(row.options)).join(" / ") || "Variant";
  // Kept for order history after its option or value was removed (it stays off for shoppers).
  return missingOptions(row, groups).length ? `${label} · option removed` : label;
};

export function VariantsCard({
  supabase,
  storeId,
  currency,
  basePrice,
  images,
  value,
  onChange,
}: {
  supabase: SupabaseClient;
  storeId: string;
  currency: string;
  basePrice: number | null;
  images: string[];
  value: VariantsState;
  onChange: (next: VariantsState) => void;
}) {
  const [attributes, setAttributes] = useState<StoreAttribute[]>([]);
  const [draftValue, setDraftValue] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkKind, setBulkKind] = useState<BulkKind>("set_price");
  const [bulkValue, setBulkValue] = useState("");
  const [pending, setPending] = useState<{ next: VariantsState; title: string; count: number } | null>(null);

  useEffect(() => {
    loadStoreAttributes(supabase, storeId).then(setAttributes).catch(() => setAttributes([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  const defaults = NEW_VARIANT_DEFAULTS;
  const setGroups = (groups: VariantGroup[]) => onChange(replanRows(value, groups, defaults));
  /** Removals: ask first when saved variants or typed data would go (they can be re-added before saving). */
  const removeWithConfirm = (groups: VariantGroup[], title: string) => {
    const next = replanRows(value, groups, defaults);
    const dropped = droppedRowsWithData(value, next);
    if (dropped.length === 0) onChange(next);
    else setPending({ next, title, count: dropped.length });
  };
  const commitName = (key: string, name: string) => {
    const next = renameGroup(value, key, name, defaults);
    if (!next) return false;
    onChange(next);
    return true;
  };
  const updateGroup = (key: string, patch: Partial<VariantGroup>) =>
    setGroups(value.groups.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  const setRows = (rows: VariantGridRow[]) => onChange({ ...value, rows });
  const updateRow = (index: number, patch: Partial<VariantGridRow>) =>
    setRows(value.rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const setDefault = (index: number) => setRows(value.rows.map((r, i) => ({ ...r, is_default: i === index })));

  const usedAttributeIds = new Set(value.groups.map((g) => g.attributeId).filter(Boolean));
  const freeAttributes = attributes.filter((a) => !usedAttributeIds.has(a.id));
  const attributeById = new Map(attributes.map((a) => [a.id, a]));

  const addValue = (g: VariantGroup) => {
    const raw = (draftValue[g.key] || "").trim();
    if (!raw) return;
    const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
    const next = [...g.values];
    for (const p of parts) if (!next.some((v) => v.value.toLowerCase() === p.toLowerCase())) next.push({ value: p, attributeValueId: null });
    updateGroup(g.key, { values: next });
    setDraftValue((d) => ({ ...d, [g.key]: "" }));
  };

  const linkAttribute = (attributeId: string) => {
    const a = attributeById.get(attributeId);
    if (!a) return;
    setGroups([...value.groups, { key: newGroupKey(), name: a.name, attributeId: a.id, values: [] }]);
  };

  const toggleAttributeValue = (g: VariantGroup, av: StoreAttribute["values"][number], on: boolean) => {
    if (on) return updateGroup(g.key, { values: [...g.values, { value: av.value, attributeValueId: av.id }] });
    const values = g.values.filter((v) => v.attributeValueId !== av.id && v.value !== av.value);
    removeWithConfirm(value.groups.map((x) => (x.key === g.key ? { ...x, values } : x)), `Remove ${av.value}?`);
  };

  // Bulk selection by variant key, so it survives re-planning.
  const rowKeys = value.rows.map((r) => variantKey(r.options));
  const selectedIndexes = rowKeys.map((k, i) => (selected.has(k) ? i : -1)).filter((i) => i >= 0);
  const allSelected = rowKeys.length > 0 && selectedIndexes.length === rowKeys.length;
  const bulkMeta = BULK_ACTIONS.find((a) => a.kind === bulkKind)!;
  const bulkNumber = Number(bulkValue);
  const canApply = selectedIndexes.length > 0 && (!bulkMeta.needsValue || (bulkValue.trim() !== "" && Number.isFinite(bulkNumber)));
  const applyBulk = () => {
    if (!canApply) return;
    setRows(applyBulkVariantEdit(value.rows, selectedIndexes, toBulkAction(bulkKind, bulkNumber), basePrice ?? null));
  };
  const toggleRow = (key: string, on: boolean) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const pricePlaceholder = basePrice !== null && basePrice !== undefined ? String(basePrice) : "0.00";

  const imagePicker = (row: VariantGridRow, index: number) => (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Image for ${comboLabel(row, value.groups)}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted"
        >
          {row.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.image_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-60 space-y-2 p-2">
        {images.length === 0 ? (
          <p className="p-1 text-sm text-muted-foreground">Add product images first.</p>
        ) : (
          <div className="grid grid-cols-4 gap-1">
            {images.map((url) => (
              <button
                key={url}
                type="button"
                aria-label="Use this image"
                onClick={() => updateRow(index, { image_url: url })}
                className="h-11 w-11 overflow-hidden rounded border hover:border-primary"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        {row.image_url && (
          <Button type="button" variant="ghost" className="min-h-11 w-full" onClick={() => updateRow(index, { image_url: null })}>
            Remove image
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className={ui.subheading}>Variants</CardTitle>
        <CardDescription>Add options like size or colour. Each combination becomes a variant you can price and stock.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Options */}
        <div className="space-y-3">
          {value.groups.map((g) => {
            const attr = g.attributeId ? attributeById.get(g.attributeId) : undefined;
            return (
              <div key={g.key} className="space-y-3 rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  {g.attributeId ? (
                    <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-2">
                      <span className="font-medium">{g.name}</span>
                      <Badge variant="outline">Attribute</Badge>
                      <Button type="button" variant="link" className="min-h-11 px-1" onClick={() => updateGroup(g.key, { attributeId: null, values: g.values.map((v) => ({ ...v, attributeValueId: null })) })}>
                        Unlink
                      </Button>
                    </div>
                  ) : (
                    <OptionNameInput name={g.name} onCommit={(next) => commitName(g.key, next)} />
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 shrink-0 text-destructive"
                    aria-label={`Remove option ${g.name || ""}`.trim()}
                    onClick={() => removeWithConfirm(value.groups.filter((x) => x.key !== g.key), `Remove ${g.name.trim() || "this option"}?`)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>

                {attr && (
                  <div className="flex flex-wrap gap-2" role="group" aria-label={`${attr.name} values`}>
                    {attr.values.map((av) => {
                      const on = g.values.some((v) => v.attributeValueId === av.id || v.value === av.value);
                      return (
                        <label key={av.id} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm ${on ? "border-primary bg-primary/5" : ""}`}>
                          <input type="checkbox" className="h-4 w-4" checked={on} onChange={(e) => toggleAttributeValue(g, av, e.target.checked)} />
                          {av.swatch_hex && <span className="h-4 w-4 rounded-full border" style={{ background: av.swatch_hex }} aria-hidden="true" />}
                          {av.value}
                        </label>
                      );
                    })}
                    {attr.values.length === 0 && <p className="text-sm text-muted-foreground">This attribute has no values yet.</p>}
                  </div>
                )}

                {g.values.length > 0 && (
                  <SortableList
                    direction="horizontal"
                    items={g.values}
                    getKey={(v) => v.value}
                    label={(v) => `Move ${v.value}`}
                    onReorder={(values) => updateGroup(g.key, { values })}
                    renderItem={(v, _i, handle) => (
                      <span className="flex max-w-full items-center rounded-md border bg-muted/40 pr-1 text-sm">
                        {handle}
                        <span className="min-w-0 break-words px-1">{v.value}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${v.value}`}
                          className="flex h-11 w-9 items-center justify-center rounded hover:text-destructive"
                          onClick={() =>
                            removeWithConfirm(
                              value.groups.map((x) => (x.key === g.key ? { ...x, values: g.values.filter((y) => y.value !== v.value) } : x)),
                              `Remove ${v.value}?`
                            )
                          }
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </span>
                    )}
                  />
                )}

                {!g.attributeId && (
                  <div className="flex gap-2">
                    <Input
                      aria-label={`Add a value to ${g.name || "this option"}`}
                      placeholder="Add a value, e.g. Small (press Enter)"
                      className="min-h-11 min-w-0 flex-1"
                      value={draftValue[g.key] || ""}
                      onChange={(e) => setDraftValue((d) => ({ ...d, [g.key]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addValue(g);
                        }
                      }}
                    />
                    <Button type="button" variant="outline" className="min-h-11" onClick={() => addValue(g)}>
                      Add
                    </Button>
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setGroups([...value.groups, { key: newGroupKey(), name: "", attributeId: null, values: [] }])}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add option
            </Button>
            {freeAttributes.length > 0 && (
              <Select value="" onValueChange={linkAttribute}>
                <SelectTrigger className="min-h-11 w-auto min-w-44" aria-label="Use attribute">
                  <SelectValue placeholder="Use attribute…" />
                </SelectTrigger>
                <SelectContent>
                  {freeAttributes.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button type="button" variant="link" className="min-h-11 px-1" asChild>
              <Link href="/dashboard/products/attributes">Manage attributes</Link>
            </Button>
          </div>
        </div>

        <AlertDialog open={Boolean(pending)} onOpenChange={(o) => !o && setPending(null)}>
          <AlertDialogContent className="w-[calc(100%-2rem)]">
            <AlertDialogHeader>
              <AlertDialogTitle>{pending?.title}</AlertDialogTitle>
              <AlertDialogDescription>
                {pending?.count === 1 ? "1 variant" : `${pending?.count} variants`} with details (stock, SKU, price or
                image) will be removed when you save. Variants with orders are turned off instead. Add it back before saving to
                restore them.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (pending) onChange(pending.next);
                  setPending(null);
                }}
              >
                Remove
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {value.overLimit && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              {VARIANT_LIMIT_MESSAGE} These options make {value.overLimit}.
            </p>
          </div>
        )}

        {/* Grid */}
        {value.rows.length > 0 && !value.overLimit && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 px-1 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={allSelected}
                  onChange={(e) => setSelected(e.target.checked ? new Set(rowKeys) : new Set())}
                />
                {selectedIndexes.length > 0 ? `${selectedIndexes.length} selected` : "Select all"}
              </label>
              <Select value={bulkKind} onValueChange={(k) => setBulkKind(k as BulkKind)}>
                <SelectTrigger className="min-h-11 w-auto min-w-44" aria-label="Bulk action">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BULK_ACTIONS.map((a) => (
                    <SelectItem key={a.kind} value={a.kind}>
                      {a.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {bulkMeta.needsValue && (
                <Input
                  type="number"
                  inputMode="decimal"
                  aria-label="Bulk value"
                  placeholder={bulkKind === "adjust_price_percent" ? "e.g. -10" : bulkKind.includes("stock") ? "e.g. 5" : currency}
                  className="min-h-11 w-28"
                  value={bulkValue}
                  onChange={(e) => setBulkValue(e.target.value)}
                />
              )}
              <Button type="button" className="min-h-11" disabled={!canApply} onClick={applyBulk}>
                Apply
              </Button>
            </div>

            {/* Desktop: table scrolls inside its own box */}
            <div className="relative hidden overflow-x-auto rounded-lg border md:block">
              <table className="w-full min-w-[1180px] text-sm">
                <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 p-2"><span className="sr-only">Select</span></th>
                    <th className="p-2">Variant</th>
                    <th className="p-2">Image</th>
                    <th className="p-2">Price ({currency})</th>
                    <th className="p-2">Sale price</th>
                    <th className="p-2">Compare-at</th>
                    <th className="p-2">Stock</th>
                    <th className="p-2">SKU</th>
                    <th className="p-2">Barcode</th>
                    <th className="p-2">Weight (kg)</th>
                    <th className="p-2">Cost</th>
                    <th className="p-2 text-center">Active</th>
                    <th className="p-2 text-center">Default</th>
                  </tr>
                </thead>
                <tbody>
                  {value.rows.map((row, i) => {
                    const name = comboLabel(row, value.groups);
                    return (
                      <tr key={rowKeys[i]} className={`border-t ${row.active === false ? "opacity-60" : ""}`}>
                        <td className="p-2">
                          <input type="checkbox" className="h-5 w-5" aria-label={`Select ${name}`} checked={selected.has(rowKeys[i])} onChange={(e) => toggleRow(rowKeys[i], e.target.checked)} />
                        </td>
                        <td className="whitespace-nowrap p-2 font-medium">{name}</td>
                        <td className="p-2">{imagePicker(row, i)}</td>
                        <td className="p-2 w-28"><NumberInput ariaLabel={`Price for ${name}`} placeholder={pricePlaceholder} value={row.price} onChange={(n) => updateRow(i, { price: n })} /></td>
                        <td className="p-2 w-28"><NumberInput ariaLabel={`Sale price for ${name}`} value={row.sale_price} onChange={(n) => updateRow(i, { sale_price: n })} /></td>
                        <td className="p-2 w-28"><NumberInput ariaLabel={`Compare-at price for ${name}`} value={row.compare_at_price} onChange={(n) => updateRow(i, { compare_at_price: n })} /></td>
                        <td className="p-2 w-24"><NumberInput ariaLabel={`Stock for ${name}`} step="1" value={row.stock ?? 0} onChange={(n) => updateRow(i, { stock: n === null ? 0 : Math.trunc(n) })} /></td>
                        <td className="p-2 w-32"><Input aria-label={`SKU for ${name}`} className="min-h-11" value={row.sku || ""} onChange={(e) => updateRow(i, { sku: e.target.value })} /></td>
                        <td className="p-2 w-32"><Input aria-label={`Barcode for ${name}`} className="min-h-11" value={row.barcode || ""} onChange={(e) => updateRow(i, { barcode: e.target.value })} /></td>
                        <td className="p-2 w-24"><NumberInput ariaLabel={`Weight for ${name}`} step="0.001" value={row.weight} onChange={(n) => updateRow(i, { weight: n })} /></td>
                        <td className="p-2 w-28"><NumberInput ariaLabel={`Cost for ${name}`} value={row.cost} onChange={(n) => updateRow(i, { cost: n, costTouched: true })} /></td>
                        <td className="p-2 text-center"><Switch aria-label={`${name} active`} checked={row.active !== false} onCheckedChange={(on) => updateRow(i, { active: on })} /></td>
                        <td className="p-2 text-center">
                          <input type="radio" name="variant-default" className="h-5 w-5" aria-label={`${name} is the default`} checked={Boolean(row.is_default)} onChange={() => setDefault(i)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile: stacked cards */}
            <div className="space-y-3 md:hidden">
              {value.rows.map((row, i) => {
                const name = comboLabel(row, value.groups);
                const field = (label: string, input: React.ReactNode) => (
                  <label className="min-w-0 space-y-1 text-xs text-muted-foreground">
                    <span>{label}</span>
                    {input}
                  </label>
                );
                return (
                  <div key={rowKeys[i]} className={`space-y-3 rounded-lg border p-3 ${row.active === false ? "opacity-70" : ""}`}>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" className="h-5 w-5 shrink-0" aria-label={`Select ${name}`} checked={selected.has(rowKeys[i])} onChange={(e) => toggleRow(rowKeys[i], e.target.checked)} />
                      {imagePicker(row, i)}
                      <p className="min-w-0 flex-1 break-words font-medium">{name}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {field(`Price (${currency})`, <NumberInput ariaLabel={`Price for ${name}`} placeholder={pricePlaceholder} value={row.price} onChange={(n) => updateRow(i, { price: n })} />)}
                      {field("Sale price", <NumberInput ariaLabel={`Sale price for ${name}`} value={row.sale_price} onChange={(n) => updateRow(i, { sale_price: n })} />)}
                      {field("Compare-at", <NumberInput ariaLabel={`Compare-at price for ${name}`} value={row.compare_at_price} onChange={(n) => updateRow(i, { compare_at_price: n })} />)}
                      {field("Stock", <NumberInput ariaLabel={`Stock for ${name}`} step="1" value={row.stock ?? 0} onChange={(n) => updateRow(i, { stock: n === null ? 0 : Math.trunc(n) })} />)}
                      {field("SKU", <Input aria-label={`SKU for ${name}`} className="min-h-11" value={row.sku || ""} onChange={(e) => updateRow(i, { sku: e.target.value })} />)}
                      {field("Barcode", <Input aria-label={`Barcode for ${name}`} className="min-h-11" value={row.barcode || ""} onChange={(e) => updateRow(i, { barcode: e.target.value })} />)}
                      {field("Weight (kg)", <NumberInput ariaLabel={`Weight for ${name}`} step="0.001" value={row.weight} onChange={(n) => updateRow(i, { weight: n })} />)}
                      {field("Cost", <NumberInput ariaLabel={`Cost for ${name}`} value={row.cost} onChange={(n) => updateRow(i, { cost: n, costTouched: true })} />)}
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="flex min-h-11 items-center gap-2 text-sm">
                        <Switch checked={row.active !== false} onCheckedChange={(on) => updateRow(i, { active: on })} aria-label={`${name} active`} />
                        Active
                      </label>
                      <label className="flex min-h-11 items-center gap-2 text-sm">
                        <input type="radio" name="variant-default-mobile" className="h-5 w-5" checked={Boolean(row.is_default)} onChange={() => setDefault(i)} />
                        Default
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">Leave a price empty to use the product price. Turned-off variants stay hidden from shoppers.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
