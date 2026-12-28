"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ChevronDown, ChevronUp, Loader2, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import RichTextField from "@/components/dashboard/RichTextField";
import { SortableList } from "@/components/dashboard/products/SortableList";
import { defaultStoreTabs } from "@/lib/products/resolveTabs";
import {
  isStandardTab,
  loadActiveThemeConfig,
  loadStoreTabs,
  mergeTabDrafts,
  tabKeyFromTitle,
  themeTitleHint,
  themeTitlesFor,
  type ActiveThemeConfig,
  type StoreTabDraft,
  type StoreTabRow,
} from "@/components/dashboard/products/productTabsData";
import type { Store } from "@/types/database";

type Draft = StoreTabDraft;

export default function ProductTabsSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [tabs, setTabs] = useState<StoreTabRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<StoreTabRow | null>(null);
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [theme, setTheme] = useState<ActiveThemeConfig | null>(null);
  const themeTitles = useMemo(() => themeTitlesFor(theme), [theme]);
  // Tabs as last loaded, so a reload can tell which drafts hold unsaved edits.
  const tabsRef = useRef<StoreTabRow[]>([]);
  useLayoutEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  const reload = useCallback(
    async (storeId: string, resetIds: string[] = []) => {
      try {
        let rows = await loadStoreTabs(supabase, storeId);
        if (rows.length === 0) {
          // Stores created before the tabs migration: add the four standard tabs once.
          await supabase.from("store_product_tabs").insert(defaultStoreTabs().map((t) => ({ ...t, store_id: storeId })));
          rows = await loadStoreTabs(supabase, storeId);
        }
        const previous = tabsRef.current;
        setTabs(rows);
        // Keep unsaved edits on other tabs; only the tab just saved takes the stored values.
        setDrafts((cur) => mergeTabDrafts(cur, previous, rows, resetIds));
      } catch {
        toast.error("Could not load your product tabs");
      }
    },
    [supabase]
  );

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }
      const { data: stores } = await supabase
        .from("stores")
        .select("*")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1);
      if (!stores?.length) {
        router.push("/login");
        return;
      }
      setStore(stores[0] as Store);
      loadActiveThemeConfig(supabase, stores[0].id).then(setTheme).catch(() => {});
      await reload(stores[0].id);
      setLoading(false);
    })();
  }, [supabase, router, reload]);

  const isDirty = (t: StoreTabRow) => {
    const d = drafts[t.id];
    return Boolean(d) && (d.title !== t.title || d.body !== (t.body_html || ""));
  };

  const saveTab = async (t: StoreTabRow) => {
    const d = drafts[t.id];
    if (!d || !store) return;
    const title = d.title.trim();
    if (!title || title.length > 60) {
      toast.error("Enter a title of up to 60 characters.");
      return;
    }
    setSavingId(t.id);
    const { error } = await supabase
      .from("store_product_tabs")
      .update({ title, body_html: d.body, updated_at: new Date().toISOString() })
      .eq("id", t.id);
    setSavingId(null);
    if (error) {
      toast.error("Could not save the tab");
      return;
    }
    toast.success(`${title} saved`);
    reload(store.id, [t.id]);
  };

  const toggle = async (t: StoreTabRow, enabled: boolean) => {
    if (!store) return;
    setTabs((cur) => cur.map((x) => (x.id === t.id ? { ...x, enabled } : x)));
    const { error } = await supabase.from("store_product_tabs").update({ enabled }).eq("id", t.id);
    if (error) {
      toast.error("Could not update the tab");
      reload(store.id);
    }
  };

  const reorder = async (next: StoreTabRow[]) => {
    if (!store) return;
    const positioned = next.map((t, i) => ({ ...t, position: i }));
    const changed = positioned.filter((t) => tabs.find((x) => x.id === t.id)?.position !== t.position);
    setTabs(positioned);
    const results = await Promise.all(changed.map((t) => supabase.from("store_product_tabs").update({ position: t.position }).eq("id", t.id)));
    if (results.some((r) => r.error)) {
      toast.error("Could not save the new order");
      reload(store.id);
    }
  };

  const add = async () => {
    if (!store) return;
    const title = newTitle.trim();
    if (!title || title.length > 60) {
      toast.error("Enter a title of up to 60 characters.");
      return;
    }
    setAdding(true);
    const key = tabKeyFromTitle(title, tabs.map((t) => t.key));
    const position = tabs.length ? Math.max(...tabs.map((t) => t.position)) + 1 : 0;
    const { data, error } = await supabase
      .from("store_product_tabs")
      .insert({ store_id: store.id, key, title, body_html: "", position, enabled: true })
      .select("id")
      .single();
    setAdding(false);
    if (error) {
      toast.error("Could not add the tab");
      return;
    }
    setNewTitle("");
    toast.success(`${title} added`);
    await reload(store.id);
    setOpen(data.id);
  };

  const remove = async (t: StoreTabRow) => {
    setConfirmDelete(null);
    if (!store || isStandardTab(t.key)) return;
    const { error } = await supabase.from("store_product_tabs").delete().eq("id", t.id);
    if (error) {
      toast.error("Could not delete the tab");
      return;
    }
    toast.success(`${t.title} deleted`);
    reload(store.id);
  };

  if (loading || !store) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" asChild>
          <Link href="/dashboard/settings" data-own-back aria-label="Back to settings">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight">Product tabs</h1>
          <p className="text-sm text-muted-foreground">These show on every product. You can change or hide them per product.</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Store tabs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <SortableList
            items={tabs}
            getKey={(t) => t.id}
            label={(t) => `Move ${t.title}`}
            onReorder={reorder}
            renderItem={(t, _i, handle) => {
              const d = drafts[t.id] || { title: t.title, body: t.body_html || "" };
              const expanded = open === t.id;
              const shownAs = themeTitleHint(t, themeTitles);
              return (
                <div className={`rounded-lg border ${t.enabled ? "" : "bg-muted/30"}`}>
                  <div className="flex items-center gap-2 p-2">
                    {handle}
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium">{t.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.enabled ? ((t.body_html || "").trim() ? "On" : "On · empty, so it's skipped") : "Off"}
                        {isStandardTab(t.key) ? " · standard" : ""}
                      </p>
                      {shownAs && <p className="text-xs text-muted-foreground">{`Shown as '${shownAs}' in your theme`}</p>}
                    </div>
                    <Switch checked={t.enabled} onCheckedChange={(on) => toggle(t, on)} aria-label={`Show ${t.title}`} />
                    <Button
                      type="button"
                      variant="ghost"
                      className="min-h-11"
                      aria-expanded={expanded}
                      onClick={() => setOpen(expanded ? null : t.id)}
                    >
                      {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      <span className="sr-only sm:not-sr-only sm:ml-1">Edit</span>
                    </Button>
                  </div>
                  {expanded && (
                    <div className="space-y-3 border-t p-3">
                      <div className="space-y-2">
                        <Label htmlFor={`store-tab-title-${t.id}`}>Title</Label>
                        <Input
                          id={`store-tab-title-${t.id}`}
                          className="min-h-11"
                          maxLength={60}
                          value={d.title}
                          onChange={(e) => setDrafts((cur) => ({ ...cur, [t.id]: { ...d, title: e.target.value } }))}
                        />
                      </div>
                      <RichTextField
                        label="Content"
                        id={`store-tab-body-${t.id}`}
                        storeId={store.id}
                        value={d.body}
                        onChange={(html) => setDrafts((cur) => ({ ...cur, [t.id]: { ...(cur[t.id] || d), body: html } }))}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {isStandardTab(t.key) ? (
                          <p className="text-xs text-muted-foreground">Standard tabs can be turned off but not deleted.</p>
                        ) : (
                          <Button type="button" variant="ghost" className="min-h-11 text-destructive" onClick={() => setConfirmDelete(t)}>
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete tab
                          </Button>
                        )}
                        <Button type="button" className="min-h-11" disabled={!isDirty(t) || savingId === t.id} onClick={() => saveTab(t)}>
                          {savingId === t.id && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Save tab
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            }}
          />

          <div className="flex flex-wrap items-end gap-2 border-t pt-4">
            <div className="min-w-0 flex-1 basis-48 space-y-2">
              <Label htmlFor="new-tab-title">Add tab</Label>
              <Input
                id="new-tab-title"
                className="min-h-11"
                maxLength={60}
                placeholder="e.g. Care"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add();
                  }
                }}
              />
            </div>
            <Button type="button" className="min-h-11" disabled={adding || !newTitle.trim()} onClick={add}>
              {adding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
              Add tab
            </Button>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent className="w-[calc(100%-2rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {confirmDelete?.title}?</AlertDialogTitle>
            <AlertDialogDescription>It disappears from every product. Product-level changes to it are kept but not shown.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => confirmDelete && remove(confirmDelete)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
