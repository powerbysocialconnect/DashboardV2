"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Plus, Save, Trash2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RichTextEditor } from "@/components/admin/pages/RichTextEditor";
import { generateJSON } from "@tiptap/html";
import { ContentFieldsForm } from "@/components/custom-storefront/ContentFieldsForm";
import { getContentSchema, fieldsFor } from "@/lib/custom-storefront/registry";
import { getRichTextExtensions, renderSanitizedRichTextHtml } from "@/lib/pages/richText";
import type { ContentDoc, Field, FieldIssue, TableValue } from "@/lib/custom-storefront/types";

type StoreRow = { id: string; name: string; current_plan_name?: string | null };

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">{children}</div>;
}

/** Rich text is stored as sanitised HTML; the editor works on a Tiptap doc. */
function htmlToDoc(html: unknown) {
  if (typeof html !== "string" || !html.trim()) return null;
  try {
    return generateJSON(html, getRichTextExtensions()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function FieldFrame({ field, error, children }: { field: Field; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{field.label}</Label>
      {field.help && <p className="text-xs text-muted-foreground">{field.help}</p>}
      {children}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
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

export default function StorefrontContentSettingsPage() {
  const supabase = createClient();
  const [store, setStore] = useState<StoreRow | null>(null);
  const [content, setContent] = useState<ContentDoc>({});
  const [issues, setIssues] = useState<FieldIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [schemaKey, setSchemaKey] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setLoading(false);

      const { data, error } = await supabase
        .from("stores")
        .select("id, name, current_plan_name")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) {
        toast.error(error?.message || "Could not load your store.");
        return setLoading(false);
      }
      const s = data as StoreRow;
      setStore(s);
      if (!getContentSchema(s)) return setLoading(false);

      try {
        const res = await fetch(`/api/dashboard/stores/${s.id}/custom-content`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not load storefront content.");
        setContent((json.content ?? {}) as ContentDoc);
        setSchemaKey(json.schemaKey ?? null);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not load storefront content.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [supabase]);

  const schema = store ? getContentSchema(store) : null;

  async function handleSave() {
    if (!store) return;
    setSaving(true);
    setIssues([]);
    try {
      const res = await fetch(`/api/dashboard/stores/${store.id}/custom-content`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const json = await res.json();
      if (res.status === 422) {
        setIssues(json.issues ?? []);
        toast.error("Check the highlighted fields.");
        return;
      }
      if (!res.ok) throw new Error(json.error || "Could not save storefront content.");
      setContent(json.content ?? content);
      toast.success("Storefront content saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save storefront content.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Shell>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full" />
      </Shell>
    );
  }

  if (!store || !schema) {
    return (
      <Shell>
        <Link href="/dashboard/settings" className="text-sm text-muted-foreground hover:underline">
          <ArrowLeft className="mr-1 inline h-4 w-4" />Back to settings
        </Link>
        <p className="text-sm text-muted-foreground">Storefront Content is not available for this store.</p>
      </Shell>
    );
  }

  const storeId = store.id;
  const fields = fieldsFor(schema, "global");

  return (
    <Shell>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/dashboard/settings" className="text-sm text-muted-foreground hover:underline">
            <ArrowLeft className="mr-1 inline h-4 w-4" />Back to settings
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">Storefront Content</h1>
          <p className="text-sm text-muted-foreground">
            Site-wide text for {store.name}. Changes show on your storefront after it refreshes.
          </p>
        </div>
        <Button className="min-h-11" onClick={handleSave} disabled={saving}>
          <Save className="mr-2 h-4 w-4" />
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Site-wide content</CardTitle>
          <CardDescription>
            Header, product tab defaults, trust row, default size guide, archive banner and footer.
            {schemaKey ? "" : " No saved content yet: fields start empty."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ContentFieldsForm
            fields={fields}
            value={content}
            onChange={setContent}
            issues={issues}
            storeId={storeId}
            disabled={saving}
            renderField={(field, ctx) => {
              switch (field.type) {
                case "image":
                  return <ImageField field={field} value={ctx.value} set={ctx.set} error={ctx.error} storeId={storeId} disabled={ctx.disabled} />;
                case "richtext":
                  return <RichField field={field} value={ctx.value} set={ctx.set} error={ctx.error} disabled={ctx.disabled} />;
                case "table":
                  return <TableField field={field} value={ctx.value} set={ctx.set} error={ctx.error} disabled={ctx.disabled} />;
                default:
                  return undefined;
              }
            }}
          />
        </CardContent>
      </Card>

      <div className="sticky bottom-0 -mx-4 border-t bg-background/95 px-4 py-3 md:-mx-6 md:px-6">
        <div className="flex items-center justify-end">
          <Button className="min-h-11" onClick={handleSave} disabled={saving}>
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </Shell>
  );
}
