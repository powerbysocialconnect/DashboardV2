"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useCallback, useEffect, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import Link from "next/link";
import { toast } from "sonner";
import { Eye, EyeOff, FilePlus2, FileText, House, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ui } from "@/components/dashboard/dashboard-shell";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDashboardSiteMode } from "@/components/dashboard/SiteModeContext";
import { fetchMenus, pageUsage, type MenuLite } from "@/lib/dashboard/menusClient";
import { starterPageIdeas } from "@/lib/pages/starterPageIdeas";
import type { Store } from "@/types/database";

interface OwnerPageRow {
  id: string;
  title: string;
  slug: string;
  content: string;
  is_published: boolean;
  show_in_header: boolean;
  show_in_footer: boolean;
  updated_at: string;
}

export default function OwnerPagesPage() {
  const w = useSiteWords();
  const siteMode = useDashboardSiteMode();
  const supabase = createClient();
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);
  const [pages, setPages] = useState<OwnerPageRow[]>([]);
  const [menus, setMenus] = useState<MenuLite[] | null>(null);
  const [planSlug, setPlanSlug] = useState("starter");
  const [canCreate, setCanCreate] = useState(true);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<OwnerPageRow | null>(null);

  const load = useCallback(async (id: string) => {
    const [res, menusData] = await Promise.all([fetch(`/api/dashboard/stores/${id}/pages`), fetchMenus(id)]);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error || "We could not load your pages.");
      return;
    }
    setPages(data.pages || []);
    setPlanSlug(data.planSlug || "starter");
    setCanCreate(Boolean(data.canCreate));
    setLimitMessage(data.limitMessage || null);
    setMenus(menusData);
  }, []);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("stores")
        .select("*")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) {
        setStore(data as Store);
        await load(data.id);
      }
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function togglePublished(p: OwnerPageRow) {
    if (!store) return;
    setBusyId(p.id);
    const res = await fetch(`/api/dashboard/stores/${store.id}/pages/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_published: !p.is_published }),
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error("We could not change this page.");
      return;
    }
    toast.success(p.is_published ? `Page hidden from your ${w.site}.` : "Page is live.");
    await load(store.id);
  }

  async function remove(p: OwnerPageRow) {
    if (!store) return;
    setBusyId(p.id);
    const res = await fetch(`/api/dashboard/stores/${store.id}/pages/${p.id}`, { method: "DELETE" });
    setBusyId(null);
    setToDelete(null);
    if (!res.ok) {
      toast.error("We could not delete this page.");
      return;
    }
    toast.success("Page deleted.");
    await load(store.id);
  }

  const addButton = canCreate ? (
    <Link href="/dashboard/pages/new" className={ui.primary}>
      <Plus className="h-4 w-4" /> Add page
    </Link>
  ) : (
    <button type="button" className={ui.primary} disabled>
      <Plus className="h-4 w-4" /> Add page
    </button>
  );

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={ui.heading}>Pages</h1>
          <p className={`mt-2 max-w-[65ch] ${ui.muted}`}>
            Pages like {siteMode ? "About me, My work or Contact" : "About us, Contact or Delivery"}. Add a page, then put it in your menu so visitors can find it.
          </p>
        </div>
        {!loading && addButton}
      </header>

      {!canCreate && limitMessage && (
        <p className="rounded-lg border border-[#E8C46B] bg-[#FFF8E5] px-4 py-3 text-sm">
          {limitMessage}{" "}
          <Link href="/dashboard/billing" className="font-semibold underline underline-offset-4">
            See plans
          </Link>
        </p>
      )}

      {/* Founder, 15 Dec 2026: the old "Page content / Homepage sections" form here was confusing
          (raw section names, empty fields). The home page is edited in the visual editor, so this
          is now one clear card that opens it. */}
      {store && siteMode && (
        <section className={`${ui.panel} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`} aria-labelledby="home-page-card">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F5F3F1]">
              <House className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="home-page-card" className="font-semibold">
                Home page
              </h2>
              <p className={`mt-1 max-w-[60ch] text-sm ${ui.muted}`}>
                The first page visitors see. Change its words, photos and sections in the editor, and see each change as you make it.
              </p>
            </div>
          </div>
          <Link href="/dashboard/theme/editor" className={`${ui.primary} sm:shrink-0`}>
            <Pencil className="h-4 w-4" /> Edit home page
          </Link>
        </section>
      )}

      {siteMode && !loading && pages.length > 0 && (
        <h2 className="-mb-4 text-lg font-semibold">Other pages</h2>
      )}

      {loading ? (
        <div className={`${ui.skeleton} h-48 w-full`} />
      ) : pages.length === 0 ? (
        <section className={`${ui.panel} p-8 text-center sm:p-12`} aria-labelledby="pages-empty">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F3F1]">
            <FilePlus2 className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 id="pages-empty" className="mt-4 text-xl font-semibold">
            You have no pages yet
          </h2>
          <p className={`mx-auto mt-2 max-w-[48ch] ${ui.muted}`}>
            {siteMode
              ? "Most websites start with a page about themselves and one for their work. Pick one to begin, or start from a blank page."
              : "Most shops start with a page about themselves and one for delivery and returns. Pick one to begin, or start from a blank page."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {starterPageIdeas(siteMode).map((idea) => (
              <Link key={idea.title} href={`/dashboard/pages/new?title=${encodeURIComponent(idea.title)}`} className={ui.button}>
                {idea.title}
              </Link>
            ))}
          </div>
          <Link href="/dashboard/pages/new" className={`${ui.primary} mt-6`}>
            <Plus className="h-4 w-4" /> Create a blank page
          </Link>
        </section>
      ) : (
        <ul className={`${ui.panel} divide-y divide-[#E5E0DA]`}>
          {pages.map((p) => {
            const used = pageUsage(menus, p);
            // A website's Blog page shows the blog posts: its Edit opens the posts, not a page text.
            const isBlog = siteMode && p.slug === "blog";
            const editHref = isBlog ? "/dashboard/blog" : `/dashboard/pages/${p.id}`;
            return (
              <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <FileText className="mt-1 h-5 w-5 shrink-0 text-[#756D67]" aria-hidden="true" />
                  <div className="min-w-0">
                    <Link href={editHref} className="block truncate font-semibold hover:underline">
                      {p.title}
                    </Link>
                    <p className="truncate text-sm text-[#6B625D]">/{p.slug}{isBlog ? " · Shows your blog posts" : ""}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${p.is_published ? "bg-[#E4F3E7] text-[#1B5E2B]" : "bg-[#F1ECE6] text-[#6B625D]"}`}>
                        {p.is_published ? "Live" : "Hidden"}
                      </span>
                      {used.length > 0 ? (
                        used.map((u) => (
                          <Link key={u} href="/dashboard/navigation" className="whitespace-nowrap rounded-full border border-[#E5E0DA] px-2.5 py-0.5 text-xs font-medium hover:bg-[#F5F3F1]">
                            {p.is_published ? `Used in: ${u}` : `In ${u}, hidden until published`}
                          </Link>
                        ))
                      ) : (
                        <Link href="/dashboard/navigation" className="whitespace-nowrap rounded-full border border-dashed border-[#B8AEA7] px-2.5 py-0.5 text-xs text-[#6B625D] hover:bg-[#F5F3F1]">
                          Not in a menu yet
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 sm:shrink-0">
                  <Link href={editHref} className={`${ui.button} min-h-10 flex-1 sm:flex-none`}>
                    <Pencil className="h-4 w-4" /> {isBlog ? "Write posts" : "Edit"}
                  </Link>
                  <button type="button" className={`${ui.button} min-h-10 px-3`} onClick={() => void togglePublished(p)} disabled={busyId === p.id} aria-label={p.is_published ? `Hide ${p.title}` : `Show ${p.title}`} title={p.is_published ? `Hide from your ${w.site}` : "Make live"}>
                    {busyId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : p.is_published ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    <span>{p.is_published ? "Hide" : "Show"}</span>
                  </button>
                  <button type="button" className={`${ui.button} min-h-10 px-3 text-[#A32929]`} onClick={() => setToDelete(p)} aria-label={`Delete ${p.title}`} title="Delete">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{toDelete?.title}&rdquo;?</DialogTitle>
            <DialogDescription>
              The page disappears from your {w.site}. Any menu link to it will stop working. This cannot be undone. To keep it, hide it instead.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={ui.button} onClick={() => setToDelete(null)}>
              Keep it
            </button>
            <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#A32929] px-5 py-2 font-semibold text-white" onClick={() => toDelete && void remove(toDelete)}>
              Delete page
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
