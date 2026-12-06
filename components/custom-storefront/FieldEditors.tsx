"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/admin/pages/RichTextEditor";
import { generateJSON } from "@tiptap/html";
import { getRichTextExtensions, renderSanitizedRichTextHtml } from "@/lib/pages/richText";
import type { Field, ProductPickerValue, TableValue } from "@/lib/custom-storefront/types";

/** Rich text is stored as sanitised HTML; the editor works on a Tiptap doc. */
function htmlToDoc(html: unknown) {
  if (typeof html !== "string" || !html.trim()) return null;
  try {
    return generateJSON(html, getRichTextExtensions()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** ContentFieldsForm already draws the label, help text and error; the editors only draw the control. */
function FieldFrame({ children }: { field: Field; error?: string; children: React.ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

function ImageField({ field, value, set, error, storeId, disabled }: {
  field: Field;
  value: unknown;
  set: (v: unknown) => void;
  error?: string;
  storeId: string;
  disabled?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const url = typeof value === "string" ? value : "";

  async function upload(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("storeId", storeId);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok || !json.url) throw new Error(json.error || "Upload failed");
      set(json.url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <FieldFrame field={field} error={error}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-20 w-20 rounded border object-cover" />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded border border-dashed text-xs text-muted-foreground">No image</div>
        )}
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm">
            <Upload className="h-4 w-4" />
            {uploading ? "Uploading…" : url ? "Replace image" : "Upload image"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={disabled || uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
          </label>
          {url && (
            <Button type="button" variant="ghost" className="min-h-11" disabled={disabled} onClick={() => set("")}>
              Remove
            </Button>
          )}
        </div>
      </div>
    </FieldFrame>
  );
}

function RichField({ field, value, set, error, disabled }: {
  field: Field;
  value: unknown;
  set: (v: unknown) => void;
  error?: string;
  disabled?: boolean;
}) {
  const [doc] = useState(() => htmlToDoc(value));
  return (
    <FieldFrame field={field} error={error}>
      <div aria-disabled={disabled}>
        <RichTextEditor
          valueDoc={doc}
          placeholder={`Write the ${field.label.toLowerCase()} text`}
          onChange={(nextDoc) => {
            if (!disabled) set(renderSanitizedRichTextHtml(nextDoc));
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground">Up to {field.max ?? 4000} characters.</p>
    </FieldFrame>
  );
}

function TableField({ field, value, set, error, disabled }: {
  field: Field;
  value: unknown;
  set: (v: unknown) => void;
  error?: string;
  disabled?: boolean;
}) {
  const table: TableValue = (value as TableValue) ?? {
    columns: ["Size", "Chest (cm)", "Length (cm)"],
    rows: [],
  };
  const cols = table.columns;

  function setRows(rows: string[][]) {
    set({ columns: cols, rows });
  }

  return (
    <FieldFrame field={field} error={error}>
      <div className="space-y-2">
        <div className="grid gap-2 text-xs font-medium text-muted-foreground" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0,1fr)) auto` }}>
          {cols.map((c) => <span key={c}>{c}</span>)}
          <span />
        </div>
        {table.rows.map((row, r) => (
          <div key={r} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0,1fr)) auto` }}>
            {cols.map((c, ci) => (
              <Input
                key={c}
                aria-label={`${field.label} row ${r + 1} ${c}`}
                maxLength={20}
                disabled={disabled}
                value={row[ci] ?? ""}
                onChange={(e) => setRows(table.rows.map((rr, i) => (i === r ? rr.map((x, j) => (j === ci ? e.target.value : x)) : rr)))}
              />
            ))}
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove row ${r + 1}`} disabled={disabled} onClick={() => setRows(table.rows.filter((_, i) => i !== r))}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" className="min-h-11" disabled={disabled || table.rows.length >= 12} onClick={() => setRows([...table.rows, cols.map(() => "")])}>
          <Plus className="mr-2 h-4 w-4" />Add size
        </Button>
      </div>
    </FieldFrame>
  );
}

function SwatchField({ field, value, set, error, disabled, colours }: {
  field: Field;
  value: unknown;
  set: (v: unknown) => void;
  error?: string;
  disabled?: boolean;
  colours: string[];
}) {
  const map = (value && typeof value === "object" ? value : {}) as Record<string, string>;
  function put(name: string, hex: string) {
    const next = { ...map };
    if (hex) next[name] = hex;
    else delete next[name];
    set(next);
  }
  return (
    <FieldFrame field={field} error={error}>
      {colours.length === 0 ? (
        <p className="text-xs text-muted-foreground">Add values to the Colour option above and they will appear here.</p>
      ) : (
        <div className="space-y-2">
          {colours.map((name) => (
            <div key={name} className="flex items-center gap-3">
              <input
                type="color"
                aria-label={`${name} swatch colour`}
                className="h-11 w-11 cursor-pointer rounded border"
                disabled={disabled}
                value={/^#[0-9a-fA-F]{6}$/.test(map[name] ?? "") ? map[name] : "#cccccc"}
                onChange={(e) => put(name, e.target.value.toUpperCase())}
              />
              <span className="min-w-24 text-sm">{name}</span>
              <Input
                aria-label={`${name} hex`}
                className="max-w-32"
                placeholder="#1A1A1A"
                maxLength={7}
                disabled={disabled}
                value={map[name] ?? ""}
                onChange={(e) => put(name, e.target.value.trim())}
              />
            </div>
          ))}
        </div>
      )}
    </FieldFrame>
  );
}

function PickerField({ field, value, set, error, disabled, products }: {
  field: Field;
  value: unknown;
  set: (v: unknown) => void;
  error?: string;
  disabled?: boolean;
  products: { id: string; name: string }[];
}) {
  const max = field.type === "productPicker" ? field.maxItems : 4;
  const v: ProductPickerValue = (value as ProductPickerValue) ?? { mode: "auto", ids: [] };
  const toggle = (id: string) => {
    const ids = v.ids.includes(id) ? v.ids.filter((x) => x !== id) : v.ids.length < max ? [...v.ids, id] : v.ids;
    set({ mode: "manual", ids });
  };
  return (
    <FieldFrame field={field} error={error}>
      <div className="space-y-3">
        <div className="flex gap-4 text-sm">
          {(["auto", "manual"] as const).map((m) => (
            <label key={m} className="flex min-h-11 items-center gap-2">
              <input type="radio" name={`picker-${field.key}`} checked={v.mode === m} disabled={disabled} onChange={() => set(m === "auto" ? { mode: "auto", ids: [] } : { mode: "manual", ids: v.ids })} />
              {m === "auto" ? "Automatic (same category, newest)" : `Choose up to ${max}`}
            </label>
          ))}
        </div>
        {v.mode === "manual" && (
          <div className="max-h-56 space-y-1 overflow-auto rounded border p-2">
            {products.length === 0 && <p className="text-xs text-muted-foreground">No other products yet.</p>}
            {products.map((p) => (
              <label key={p.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" disabled={disabled || (!v.ids.includes(p.id) && v.ids.length >= max)} checked={v.ids.includes(p.id)} onChange={() => toggle(p.id)} />
                {p.name}
              </label>
            ))}
          </div>
        )}
      </div>
    </FieldFrame>
  );
}

export interface FieldEditorOptions {
  storeId: string;
  /** Colour option values from the product form (swatchMap). */
  colours?: string[];
  /** Other products in this store (productPicker). */
  products?: { id: string; name: string }[];
}

/** `renderField` implementation for ContentFieldsForm covering every non-built-in field type. */
export function renderContentField(
  field: Field,
  ctx: { value: unknown; set: (v: unknown) => void; error?: string; disabled?: boolean },
  opts: FieldEditorOptions
): React.ReactNode {
  const p = { field, value: ctx.value, set: ctx.set, error: ctx.error, disabled: ctx.disabled };
  switch (field.type) {
    case "image":
      return <ImageField {...p} storeId={opts.storeId} />;
    case "richtext":
      return <RichField {...p} />;
    case "table":
      return <TableField {...p} />;
    case "swatchMap":
      return <SwatchField {...p} colours={opts.colours ?? []} />;
    case "productPicker":
      return <PickerField {...p} products={opts.products ?? []} />;
    default:
      return undefined;
  }
}
