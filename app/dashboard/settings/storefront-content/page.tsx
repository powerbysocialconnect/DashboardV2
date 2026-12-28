"use client";

import { useEffect, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { renderContentField } from "@/components/custom-storefront/FieldEditors";
import { ContentFieldsForm } from "@/components/custom-storefront/ContentFieldsForm";
import { getContentSchema, fieldsFor } from "@/lib/custom-storefront/registry";
import type { ContentDoc, FieldIssue } from "@/lib/custom-storefront/types";

type StoreRow = { id: string; name: string; current_plan_name?: string | null };

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">{children}</div>;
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
        .eq(...(await activeStoreFilter(user.id)))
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
        <Link href="/dashboard/settings" data-own-back className="text-sm text-muted-foreground hover:underline">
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
          <Link href="/dashboard/settings" data-own-back className="text-sm text-muted-foreground hover:underline">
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
            renderField={(field, ctx) => renderContentField(field, ctx, { storeId })}
          />
        </CardContent>
      </Card>

      <div data-save-bar className="sticky bottom-0 -mx-4 border-t bg-background/95 px-4 py-3 md:-mx-6 md:px-6">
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
