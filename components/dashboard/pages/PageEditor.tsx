"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Check, ChevronDown, Eye, Loader2, Monitor, Pencil, Smartphone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { PageSection } from "@/types/database";
import { ui } from "@/components/dashboard/dashboard-shell";
import { PartsEditor, type PageChoice } from "@/components/dashboard/pages/PartsEditor";
import { PagePreview } from "@/components/dashboard/pages/PagePreview";
import { AddToMenuDialog } from "@/components/dashboard/pages/AddToMenuDialog";
import { slugFromTitle } from "@/lib/pages/ownerPageContent";
import { fetchMenus, pageUsage, type MenuLite } from "@/lib/dashboard/menusClient";
import { getPublicStoreUrl } from "@/lib/dashboard/storeUrl";

type Part = PageSection & Record<string, any>;
type SaveState = "idle" | "saving" | "saved" | "error";

interface LoadedPage {
  id: string;
  title: string;
  slug: string;
  sections: Part[];
  seo_title: string | null;
  seo_description: string | null;
  is_published: boolean;
  show_in_header: boolean;
  show_in_footer: boolean;
  updated_at: string;
}

const backupKey = (storeId: string, pageId: string) => `pixeo:page-backup:${storeId}:${pageId}`;

export function PageEditor({ pageId: initialPageId, initialTitle = "" }: { pageId?: string; initialTitle?: string }) {
  const w = useSiteWords();
  const supabase = createClient();
  const router = useRouter();

  const [storeId, setStoreId] = useState<string | null>(null);
  const [storeUrl, setStoreUrl] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [allPages, setAllPages] = useState<PageChoice[]>([]);
  const [menus, setMenus] = useState<MenuLite[] | null>(null);

  const [pageId, setPageId] = useState<string | undefined>(initialPageId);
  const [title, setTitle] = useState(initialTitle);
  const [slug, setSlug] = useState(slugFromTitle(initialTitle));
  const [slugTouched, setSlugTouched] = useState(false);
  const [parts, setParts] = useState<Part[]>([]);
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [published, setPublished] = useState(false);
  const [flags, setFlags] = useState({ header: false, footer: false });

  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [menuPrompt, setMenuPrompt] = useState(false);
  const [restore, setRestore] = useState<string | null>(null);
  const [serverUpdatedAt, setServerUpdatedAt] = useState<string | null>(null);

  const latest = useRef({ title, slug, parts, seoTitle, seoDescription, published, pageId });
  latest.current = { title, slug, parts, seoTitle, seoDescription, published, pageId };
  const saving = useRef(false);
  const everPublishedHere = useRef(false);

  // Load the store, the list of pages (for link choices), and the page being edited.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data: store } = await supabase
        .from("stores")
        .select("id, subdomain, custom_storefront_url")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!store || cancelled) return;
      setStoreId(store.id);
      setStoreUrl(getPublicStoreUrl(store, window.location.host));
      const [listRes, menusData] = await Promise.all([fetch(`/api/dashboard/stores/${store.id}/pages`), fetchMenus(store.id)]);
      if (cancelled) return;
      setMenus(menusData);
      if (listRes.ok) {
        const json = await listRes.json();
        setAllPages((json.pages || []).map((p: any) => ({ slug: p.slug, title: p.title })));
      }
      if (initialPageId) {
        const res = await fetch(`/api/dashboard/stores/${store.id}/pages/${initialPageId}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.page) {
          setLoadError(json.error || "We could not open this page.");
        } else {
          const p = json.page as LoadedPage;
          setTitle(p.title);
          setSlug(p.slug);
          setSlugTouched(true);
          setParts(p.sections || []);
          setSeoTitle(p.seo_title || "");
          setSeoDescription(p.seo_description || "");
          setPublished(p.is_published);
          setFlags({ header: p.show_in_header, footer: p.show_in_footer });
          setServerUpdatedAt(p.updated_at);
          try {
            const raw = localStorage.getItem(backupKey(store.id, p.id));
            if (raw) {
              const b = JSON.parse(raw);
              if (b?.savedAt && b.savedAt > new Date(p.updated_at).getTime() && JSON.stringify(b.parts) !== JSON.stringify(p.sections)) {
                setRestore(raw);
              }
            }
          } catch {
            /* ignore a broken backup */
          }
        }
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const touch = useCallback(() => {
    setDirty(true);
    setSaveState("idle");
    setError(null);
  }, []);

  // Keep a copy on this device so a closed tab or lost connection never loses words.
  useEffect(() => {
    if (!dirty || !storeId) return;
    const key = backupKey(storeId, pageId || "new");
    try {
      localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), title, slug, parts, seoTitle, seoDescription }));
    } catch {
      /* storage full or blocked */
    }
  }, [dirty, storeId, pageId, title, slug, parts, seoTitle, seoDescription]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = useCallback(
    async (opts: { publish?: boolean; hide?: boolean; quiet?: boolean } = {}) => {
      const cur = latest.current;
      if (!storeId || saving.current) return false;
      if (!cur.title.trim()) {
        if (!opts.quiet) setError("Give your page a title first.");
        return false;
      }
      const nextPublished = opts.publish ? true : opts.hide ? false : cur.published;
      const body = {
        title: cur.title.trim(),
        slug: cur.slug || slugFromTitle(cur.title),
        sections: cur.parts,
        seo_title: cur.seoTitle,
        seo_description: cur.seoDescription,
        is_published: nextPublished,
      };
      saving.current = true;
      setSaveState("saving");
      try {
        const creating = !cur.pageId;
        const res = await fetch(
          creating ? `/api/dashboard/stores/${storeId}/pages` : `/api/dashboard/stores/${storeId}/pages/${cur.pageId}`,
          { method: creating ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg =
            res.status === 409
              ? "Another page already uses this web address. Change it under Page settings."
              : json.code === "plan_limit"
                ? json.error || "Your plan has reached its page limit."
                : json.error || "We could not save this page.";
          throw new Error(msg);
        }
        const saved = json.page;
        if (creating && saved?.id) {
          setPageId(saved.id);
          // Switch the address bar without reloading, so nobody loses their place while typing.
          window.history.replaceState(null, "", `/dashboard/pages/${saved.id}`);
          try {
            localStorage.removeItem(backupKey(storeId, "new"));
          } catch {}
        }
        setSlug(saved?.slug || body.slug);
        setPublished(nextPublished);
        setServerUpdatedAt(saved?.updated_at || new Date().toISOString());
        setSaveState("saved");
        setDirty(false);
        const id = saved?.id || cur.pageId;
        if (id) {
          try {
            localStorage.removeItem(backupKey(storeId, id));
          } catch {}
        }
        if (opts.publish && !cur.published) {
          everPublishedHere.current = true;
          const used = id ? pageUsage(menus, { id, show_in_header: flags.header, show_in_footer: flags.footer }) : [];
          if (used.length === 0) setMenuPrompt(true);
          toast.success("Your page is live.");
        } else if (!opts.quiet) {
          toast.success(opts.hide ? `Page hidden from your ${w.site}.` : "Saved.");
        }
        return true;
      } catch (e) {
        setSaveState("error");
        setError(e instanceof Error ? e.message : "We could not save this page.");
        return false;
      } finally {
        saving.current = false;
      }
    },
    [storeId, menus, flags]
  );

  // Hidden pages (and new ones) save by themselves; a live page waits for "Save changes".
  useEffect(() => {
    if (!dirty || published || !title.trim()) return;
    const t = setTimeout(() => void save({ quiet: true }), 2000);
    return () => clearTimeout(t);
  }, [dirty, published, title, slug, parts, seoTitle, seoDescription, save]);

  const onTitle = (v: string) => {
    setTitle(v);
    if (!slugTouched) setSlug(slugFromTitle(v));
    touch();
  };

  const pageUrl = useMemo(() => (storeUrl && slug ? `${storeUrl.replace(/\/$/, "")}/${slug}` : undefined), [storeUrl, slug]);
  const used = pageId ? pageUsage(menus, { id: pageId, show_in_header: flags.header, show_in_footer: flags.footer }) : [];

  if (loading) return <div className={`${ui.skeleton} h-96 w-full`} />;
  if (loadError)
    return (
      <div className={`${ui.panel} p-8`}>
        <p className="font-semibold">{loadError}</p>
        <Link href="/dashboard/pages" data-own-back className={`${ui.button} mt-4`}>
          <ArrowLeft className="h-4 w-4" /> Back to pages
        </Link>
      </div>
    );

  const statusText =
    saveState === "saving"
      ? "Saving..."
      : saveState === "error"
        ? "Not saved"
        : dirty
          ? published
            ? "Changes not saved yet"
            : "Saving soon..."
          : pageId
            ? published
              ? "All changes saved"
              : "Draft saved"
            : "New page";

  return (
    <div className="pb-16">
      <div className="sticky top-0 z-20 -mx-4 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E0DA] bg-[#FAFAFA]/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/dashboard/pages" className={`${ui.button} min-h-10 px-3`} data-own-back aria-label="Back to pages">
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Pages</span>
          </Link>
          <span className={`inline-flex items-center gap-1.5 text-sm ${saveState === "error" ? "text-[#A32929]" : ui.muted}`} role="status">
            {saveState === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : saveState === "idle" && !dirty && pageId ? <Check className="h-3.5 w-3.5" /> : null}
            {statusText}
          </span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${published ? "bg-[#E4F3E7] text-[#1B5E2B]" : "bg-[#F1ECE6] text-[#6B625D]"}`}>
            {published ? "Live" : "Hidden"}
          </span>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto max-sm:[&>button]:px-3">
          <div className="inline-flex shrink-0 rounded-lg border border-[#E5E0DA] bg-white p-0.5" role="group" aria-label="Edit or preview">
            <button type="button" aria-pressed={mode === "edit"} onClick={() => setMode("edit")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium sm:px-3 ${mode === "edit" ? "bg-[#141312] text-white" : ""}`}>
              <Pencil className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" /> Edit
            </button>
            <button type="button" aria-pressed={mode === "preview"} onClick={() => setMode("preview")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium sm:px-3 ${mode === "preview" ? "bg-[#141312] text-white" : ""}`}>
              <Eye className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" /> Preview
            </button>
          </div>
          {published ? (
            <button type="button" className={ui.primary} disabled={!dirty || saveState === "saving"} onClick={() => void save()}>
              Save changes
            </button>
          ) : (
            <>
              <button type="button" className={`${ui.button} shrink-0 whitespace-nowrap`} disabled={!dirty || saveState === "saving"} onClick={() => void save()}>
                Save draft
              </button>
              <button type="button" className={`${ui.primary} shrink-0 whitespace-nowrap`} disabled={saveState === "saving" || !title.trim()} onClick={() => void save({ publish: true })}>
                Publish page
              </button>
            </>
          )}
        </div>
      </div>

      {restore && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E8C46B] bg-[#FFF8E5] px-4 py-3 text-sm" role="alert">
          <span>We kept some changes on this device that never reached your {w.site}.</span>
          <span className="flex gap-2">
            <button
              type="button"
              className={`${ui.button} min-h-9`}
              onClick={() => {
                try {
                  const b = JSON.parse(restore);
                  setTitle(b.title ?? title);
                  setSlug(b.slug ?? slug);
                  setParts(b.parts ?? parts);
                  setSeoTitle(b.seoTitle ?? seoTitle);
                  setSeoDescription(b.seoDescription ?? seoDescription);
                  touch();
                } catch {}
                setRestore(null);
              }}
            >
              Bring them back
            </button>
            <button
              type="button"
              className={`${ui.button} min-h-9`}
              onClick={() => {
                if (storeId && pageId) localStorage.removeItem(backupKey(storeId, pageId));
                setRestore(null);
              }}
            >
              Throw them away
            </button>
          </span>
        </div>
      )}

      {error && (
        <p className="mb-6 rounded-lg border border-[#E7B3B3] bg-[#FBEAEA] px-4 py-3 text-sm text-[#7A1F1F]" role="alert">
          {error}
        </p>
      )}

      {mode === "preview" ? (
        <div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className={`text-sm ${ui.muted}`}>This is a quick preview. Your {w.site} adds your theme&apos;s fonts and colours.</p>
            <div className="inline-flex rounded-lg border border-[#E5E0DA] bg-white p-0.5" role="group" aria-label="Preview size">
              <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm ${device === "desktop" ? "bg-[#141312] text-white" : ""}`}>
                <Monitor className="h-3.5 w-3.5" /> Computer
              </button>
              <button type="button" aria-pressed={device === "phone"} onClick={() => setDevice("phone")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm ${device === "phone" ? "bg-[#141312] text-white" : ""}`}>
                <Smartphone className="h-3.5 w-3.5" /> Phone
              </button>
            </div>
          </div>
          <PagePreview title={title} parts={parts} device={device} storeId={storeId ?? undefined} />
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-6">
            <div>
              <label htmlFor="page-title" className={ui.label}>
                Page title
              </label>
              <input
                id="page-title"
                className={`${ui.input} text-xl font-semibold`}
                value={title}
                maxLength={100}
                placeholder="For example: About us"
                onChange={(e) => onTitle(e.target.value)}
                autoFocus={!pageId}
              />
            </div>
            {storeId && (
              <PartsEditor
                parts={parts}
                storeId={storeId}
                pages={allPages}
                onChange={(next) => {
                  setParts(next);
                  touch();
                }}
              />
            )}
          </div>
          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start" aria-label="Page settings">
            <div className={`${ui.panel} space-y-5 p-5`}>
              <h2 className="text-base font-semibold">Page settings</h2>
              <details className="group rounded-lg border border-[#E5E0DA] px-3 py-2">
                <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium ${ui.focus}`}>
                  <span>
                    Advanced
                    <span className={`ml-2 font-normal ${ui.muted}`}>Page address</span>
                  </span>
                  <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="pb-2 pt-2">
                  <label htmlFor="page-slug" className={ui.label}>
                    Page address
                  </label>
                  <div className="flex items-center gap-2">
                    <span className={`shrink-0 text-sm ${ui.muted}`}>{(storeUrl || "yourstore.com").replace(/^https?:\/\//, "").replace(/\/$/, "")}/</span>
                    <input
                      id="page-slug"
                      className={ui.input}
                      value={slug}
                      onChange={(e) => {
                        setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                        setSlugTouched(true);
                        touch();
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-sm text-[#6B625D]">Filled in for you from the title. Only change it if you need to.</p>
                </div>
              </details>
              <div>
                <span className={ui.label}>Where it shows</span>
                {used.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {used.map((u) => (
                      <span key={u} className="rounded-full bg-[#F1ECE6] px-2.5 py-1 text-xs font-medium">
                        {u}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#6B625D]">Not in any menu yet.</p>
                )}
                <Link href="/dashboard/navigation" className="mt-2 inline-block text-sm font-medium underline underline-offset-4">
                  Change menus
                </Link>
              </div>
              {pageId && published && pageUrl && (
                <a href={pageUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-medium underline underline-offset-4">
                  View this page on your {w.site}
                </a>
              )}
              {pageId && published && (
                <button type="button" className={`${ui.button} w-full`} onClick={() => void save({ hide: true })}>
                  Hide this page
                </button>
              )}
            </div>
            <div className={`${ui.panel} space-y-5 p-5`}>
              <div>
                <h2 className="text-base font-semibold">How it looks on Google</h2>
                <p className="mt-1 text-sm text-[#6B625D]">Optional. We use your page title if you leave this empty.</p>
              </div>
              <div>
                <label htmlFor="seo-title" className={ui.label}>
                  Title on Google
                </label>
                <input id="seo-title" className={ui.input} maxLength={70} value={seoTitle} onChange={(e) => { setSeoTitle(e.target.value); touch(); }} />
                <p className="mt-1.5 text-sm text-[#6B625D]">{seoTitle.length} of 70 letters</p>
              </div>
              <div>
                <label htmlFor="seo-desc" className={ui.label}>
                  Short description
                </label>
                <textarea id="seo-desc" rows={3} className={ui.input} maxLength={170} value={seoDescription} onChange={(e) => { setSeoDescription(e.target.value); touch(); }} />
                <p className="mt-1.5 text-sm text-[#6B625D]">{seoDescription.length} of 170 letters</p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {storeId && pageId && (
        <AddToMenuDialog
          open={menuPrompt}
          onOpenChange={setMenuPrompt}
          storeId={storeId}
          page={{ id: pageId, title }}
          onDone={async () => setMenus(await fetchMenus(storeId))}
        />
      )}
    </div>
  );
}
