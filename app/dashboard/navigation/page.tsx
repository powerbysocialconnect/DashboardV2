"use client";

import { useDashboardSiteMode, useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CornerDownRight,
  CornerUpLeft,
  ExternalLink,
  GripVertical,
  ListPlus,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ui } from "@/components/dashboard/dashboard-shell";
import { LinkPicker } from "@/components/theme-editor/LinkPicker";
import type { StructuredLinkValue } from "@/lib/themes/linkValue";
import type { MenuLinkType, StoreMenu, StoreMenuItem } from "@/lib/menus/types";
import { itemsToPayload, newDraftItem, reorderItems, type DraftItem, toDraft } from "@/lib/dashboard/menuDraft";

const TYPE_NAME: Record<MenuLinkType, string> = { page: "Page", category: "Category", product: "Product", custom: "Web address" };

export default function NavigationPage() {
  const w = useSiteWords();
  const isSite = useDashboardSiteMode();
  const supabase = createClient();
  const [storeId, setStoreId] = useState<string | null>(null);
  const [menus, setMenus] = useState<StoreMenu[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState<"header" | "footer" | "both" | null>(null);
  // Links the store already shows in a place that has no menu yet (from page settings or the theme).
  const [shown, setShown] = useState<{ header: string[]; footer: string[] }>({ header: [], footer: [] });
  const [pagesToAdd, setPagesToAdd] = useState<{ id: string; title: string }[]>([]);

  const active = useMemo(() => menus?.find((m) => m.id === activeId) ?? null, [menus, activeId]);

  const load = useCallback(async (sid: string, keepActive?: string | null) => {
    const res = await fetch(`/api/dashboard/stores/${sid}/menus`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "We could not load your menus.");
      setMenus([]);
      return;
    }
    const list = (json.menus || []) as StoreMenu[];
    setMenus(list);
    setShown({ header: json.suggestions?.header ?? [], footer: json.suggestions?.footer ?? [] });
    const pick = list.find((m) => m.id === keepActive) ?? list.find((m) => m.location === "header") ?? list[0] ?? null;
    setActiveId(pick?.id ?? null);
    setItems(pick ? toDraft(pick.items) : []);
    setDirty(false);
  }, []);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data: store } = await supabase
        .from("stores")
        .select("id")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!store) {
        setMenus([]);
        return;
      }
      setStoreId(store.id);
      await load(store.id);
      const res = await fetch(`/api/dashboard/stores/${store.id}/pages`);
      if (res.ok) {
        const json = await res.json();
        setPagesToAdd((json.pages || []).filter((p: any) => p.is_published).map((p: any) => ({ id: p.id, title: p.title })));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function switchMenu(id: string) {
    if (dirty && !window.confirm("You have changes that are not saved. Leave them behind?")) return;
    const m = menus?.find((x) => x.id === id);
    setActiveId(id);
    setItems(m ? toDraft(m.items) : []);
    setDirty(false);
  }

  const change = (next: DraftItem[]) => {
    setItems(next);
    setDirty(true);
  };

  async function save() {
    if (!storeId || !active) return;
    if (items.some((i) => !i.label.trim() || (i.children || []).some((c) => !c.label.trim()))) {
      toast.error("Every link needs a name.");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/dashboard/stores/${storeId}/menus/${active.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: active.title, location: active.location, items: itemsToPayload(items) }),
    });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      toast.error(json.error || "We could not save this menu.");
      return;
    }
    toast.success(`Menu saved. It is live on your ${w.site}.`);
    await load(storeId, active.id);
  }

  async function postMenu(sid: string, location: "header" | "footer"): Promise<string | null> {
    const res = await fetch(`/api/dashboard/stores/${sid}/menus`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: location === "header" ? "Header menu" : "Footer menu", location }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.menu?.id) {
      toast.error(json.error || "We could not create this menu.");
      return null;
    }
    return json.menu.id as string;
  }

  async function createMenu(location: "header" | "footer") {
    if (!storeId || creating) return;
    setCreating(location);
    const id = await postMenu(storeId, location);
    setCreating(null);
    if (id) await load(storeId, id);
  }

  // Turn the links the store already shows into real menus, so they can be renamed, moved or removed here.
  async function bringIn() {
    if (!storeId || creating) return;
    setCreating("both");
    let first: string | null = null;
    for (const place of ["header", "footer"] as const) {
      if (shown[place].length === 0) continue;
      const id = await postMenu(storeId, place);
      if (!id) break;
      first = first ?? id;
    }
    setCreating(null);
    await load(storeId, first);
  }

  // Everything that is in this menu already, so "add my pages" never makes doubles.
  const usedPageIds = useMemo(() => {
    const ids = new Set<string>();
    for (const i of items) {
      if (i.linkType === "page" && i.targetId) ids.add(i.targetId);
      for (const c of i.children || []) if (c.linkType === "page" && c.targetId) ids.add(c.targetId);
    }
    return ids;
  }, [items]);
  const missingPages = pagesToAdd.filter((p) => !usedPageIds.has(p.id));

  return (
    <div className="space-y-8 pb-24">
      <header>
        <h1 className={ui.heading}>Menus</h1>
        <p className={`mt-2 max-w-[65ch] ${ui.muted}`}>
          The links at the top (Header) and bottom (Footer) of your {w.site}. {isSite ? "Pick a page or paste any web address." : "Pick a page, category or product, or paste any web address."}
        </p>
      </header>

      {error && <p className="rounded-lg border border-[#E7B3B3] bg-[#FBEAEA] px-4 py-3 text-sm text-[#7A1F1F]" role="alert">{error}</p>}

      {menus === null ? (
        <div className={`${ui.skeleton} h-64 w-full`} />
      ) : menus.length === 0 ? (
        <section className={`${ui.panel} p-8 text-center sm:p-12`} aria-labelledby="menus-empty">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F3F1]">
            <ListPlus className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 id="menus-empty" className="mt-4 text-xl font-semibold">
            {shown.header.length + shown.footer.length > 0 ? `Your ${w.site}\u2019s links are not in Menus yet` : "You have no menus yet"}
          </h2>
          <p className={`mx-auto mt-2 max-w-[52ch] ${ui.muted}`}>
            The Header menu sits at the top of every page. The Footer menu sits at the bottom. A new menu starts with the pages your {w.site} already shows there. Then add more links.
          </p>
          {(shown.header.length > 0 || shown.footer.length > 0) && (
            <div className="mx-auto mt-6 max-w-[52ch] rounded-lg border border-[#E5E0DA] bg-[#FAF8F6] p-4 text-left" data-testid="menus-bring-in">
              <p className="text-sm font-semibold">Your {w.site} already shows these links</p>
              <dl className="mt-2 space-y-1 text-sm text-[#514A45]">
                {shown.header.length > 0 && (
                  <div>
                    <dt className="inline font-medium">Header: </dt>
                    <dd className="inline">{shown.header.join(", ")}</dd>
                  </div>
                )}
                {shown.footer.length > 0 && (
                  <div>
                    <dt className="inline font-medium">Footer: </dt>
                    <dd className="inline">{shown.footer.join(", ")}</dd>
                  </div>
                )}
              </dl>
              <button type="button" className={`${ui.primary} mt-3 w-full justify-center sm:w-auto`} disabled={creating !== null} onClick={() => void bringIn()}>
                {creating === "both" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ListPlus className="h-4 w-4" aria-hidden="true" />}
                Bring these into Menus
              </button>
            </div>
          )}
          {(() => {
            // With links to bring in, that is the one main button. Create buttons are only for a place with nothing to bring in.
            const anyToBring = shown.header.length > 0 || shown.footer.length > 0;
            const places = (["header", "footer"] as const).filter((loc) => shown[loc].length === 0);
            if (places.length === 0) return null;
            return (
              <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row" data-testid="menus-create-missing">
                {places.map((loc, i) => (
                  <button
                    key={loc}
                    type="button"
                    className={`${!anyToBring && i === 0 ? ui.primary : ui.button} justify-center`}
                    disabled={creating !== null}
                    onClick={() => void createMenu(loc)}
                  >
                    {creating === loc ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                    {loc === "header" ? "Create Header menu" : "Create Footer menu"}
                  </button>
                ))}
              </div>
            );
          })()}
        </section>
      ) : (
        <>
          <div role="tablist" aria-label="Menus" className="flex flex-wrap gap-2">
            {menus.map((m) => (
              <button
                key={m.id}
                role="tab"
                type="button"
                aria-selected={m.id === activeId}
                onClick={() => switchMenu(m.id)}
                className={`min-h-11 rounded-lg border px-4 text-sm font-semibold ${m.id === activeId ? "border-[#141312] bg-[#141312] text-white" : "border-[#E5E0DA] bg-white hover:bg-[#F5F3F1]"}`}
              >
                {m.location === "header" ? "Header menu" : m.location === "footer" ? "Footer menu" : m.title}
              </button>
            ))}
            {(["header", "footer"] as const)
              .filter((loc) => !menus.some((m) => m.location === loc))
              .map((loc) => (
                <button
                  key={loc}
                  type="button"
                  disabled={creating !== null}
                  onClick={() => void createMenu(loc)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-dashed border-[#B8AEA7] px-4 text-sm font-medium text-[#514A45] hover:bg-[#F5F3F1]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {loc === "header" ? "Header menu" : "Footer menu"}
                  {shown[loc].length > 0 && <span className="text-[#6B625D]">({shown[loc].length} {shown[loc].length === 1 ? "link" : "links"} on your {w.site})</span>}
                </button>
              ))}
          </div>

          <div className={`${ui.panel} p-4 sm:p-6`}>
            {items.length === 0 ? (
              <div className="py-6 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F3F1]">
                  <ListPlus className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-xl font-semibold">This menu has no links yet</h2>
                <p className={`mx-auto mt-2 max-w-[48ch] ${ui.muted}`}>Add a link below. Most {w.shops} start with {w.menuStarters}.</p>
              </div>
            ) : (
              <MenuItems items={items} onChange={change} storeId={storeId!} />
            )}

            {missingPages.length > 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-3 rounded-lg bg-[#F5F3F1] px-4 py-3 text-sm">
                <span>
                  {missingPages.length === 1 ? "1 live page is" : `${missingPages.length} live pages are`} not in this menu.
                </span>
                <button
                  type="button"
                  className={`${ui.button} min-h-9`}
                  onClick={() => change([...items, ...missingPages.map((p) => newDraftItem({ label: p.title, linkType: "page", targetId: p.id }))])}
                >
                  Add {missingPages.length === 1 ? "it" : "them all"}
                </button>
              </div>
            )}

            <AddLink storeId={storeId!} onAdd={(it) => change([...items, it])} />
          </div>
        </>
      )}

      <div data-save-bar className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E0DA] bg-white/95 px-4 py-3 backdrop-blur lg:left-64" hidden={!dirty && !saving}>
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium" role="status">
            {saving ? "Saving..." : "You have changes that are not saved."}
          </p>
          <div className="flex gap-2">
            <button type="button" className={ui.button} disabled={saving} onClick={() => storeId && load(storeId, activeId)}>
              Discard changes
            </button>
            <button type="button" className={ui.primary} disabled={saving} onClick={() => void save()}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AddLink({ storeId, onAdd }: { storeId: string; onAdd: (item: DraftItem) => void }) {
  const [label, setLabel] = useState("");
  const [value, setValue] = useState<StructuredLinkValue | null>(null);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" className={`${ui.button} mt-6`} onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> Add a link
      </button>
    );
  }
  const ready = Boolean(value && (value.url || value.id) && (label.trim() || value.label));
  return (
    <div className="mt-6 space-y-4 rounded-lg border border-[#E5E0DA] p-4">
      <h3 className="font-semibold">Add a link</h3>
      <div>
        <span className={ui.label}>Where should it go?</span>
        <LinkPicker
          storeId={storeId}
          value={value}
          valueMode="structured"
          onChange={(v) => {
            if (typeof v !== "string") setValue(v);
          }}
        />
      </div>
      <div>
        <label htmlFor="menu-new-label" className={ui.label}>
          Name shown in the menu
        </label>
        <input
          id="menu-new-label"
          className={ui.input}
          value={label}
          placeholder={value?.label || "For example: About us"}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          className={ui.primary}
          disabled={!ready}
          onClick={() => {
            if (!value) return;
            const menuLinkType: MenuLinkType =
              value.type === "post" || (value.type === "page" && !value.id)
                ? "custom"
                : value.type;
            onAdd(
              newDraftItem({
                label: (label || value.label || "").trim(),
                linkType: menuLinkType,
                targetId: menuLinkType === "custom" ? null : value.id ?? null,
                targetUrl: menuLinkType === "custom" ? value.url : null,
              })
            );
            setLabel("");
            setValue(null);
            setOpen(false);
          }}
        >
          Add to menu
        </button>
        <button type="button" className={ui.button} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function MenuItems({ items, onChange, storeId }: { items: DraftItem[]; onChange: (next: DraftItem[]) => void; storeId: string }) {
  // Pointer drag (mouse and touch): the grabbed row moves live as it passes other rows
  // of the same list, top level or one dropdown (founder, 15 Dec 2026).
  const [dragKey, setDragKey] = useState<string | null>(null);
  const drag = useRef<{ parent: string | null; index: number; key: string } | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Smooth drag (founder, 15 Dec 2026: "needs to be more smooth"): the list order stays put while
  // dragging. The grabbed row follows the pointer and the other rows glide out of its way, then the
  // new order is saved to the draft once, on drop. No swapping mid-drag, so rows of different
  // heights can't flicker back and forth.
  const startDrag = (parent: string | null, index: number, key: string) => (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (drag.current) return;
    e.preventDefault();
    const group = parent ?? "top";
    const rows = Array.from(document.querySelectorAll<HTMLElement>(`[data-drag-group="${CSS.escape(group)}"]`));
    const self = rows[index];
    if (!self) return;
    drag.current = { parent, index, key };
    setDragKey(key);
    const sy0 = window.scrollY;
    const rects = rows.map((r) => {
      const b = r.getBoundingClientRect();
      return { top: b.top + sy0, h: b.height };
    });
    const step = rects[index].h + (rows.length > 1 ? Math.max(0, (rects[1].top - rects[0].top) - rects[0].h) : 8);
    const startY = e.clientY + sy0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const glide = reduce ? "none" : "transform 200ms cubic-bezier(.2,.8,.2,1)";
    rows.forEach((r, j) => {
      r.style.transition = j === index ? "none" : glide;
      r.style.willChange = "transform";
    });
    self.style.position = "relative";
    self.style.zIndex = "20";
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";

    let lastY = e.clientY;
    let target = index;
    let raf = 0;
    const update = () => {
      const dy = lastY + window.scrollY - startY;
      self.style.transform = `translate3d(0, ${dy}px, 0) scale(1.01)`;
      const centre = rects[index].top + rects[index].h / 2 + dy;
      let t = index;
      for (let j = 0; j < rects.length; j++) {
        if (j === index) continue;
        const mid = rects[j].top + rects[j].h / 2;
        if (j > index && centre > mid) t = Math.max(t, j);
        if (j < index && centre < mid) t = Math.min(t, j);
      }
      target = t;
      rows.forEach((r, j) => {
        if (j === index) return;
        const shift = j > index && j <= t ? -step : j < index && j >= t ? step : 0;
        r.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : "";
      });
    };
    // keep scrolling while the pointer rests near the top or bottom edge
    const tick = () => {
      const edge = 80;
      const speed = lastY < edge ? -(edge - lastY) / 5 : lastY > window.innerHeight - edge ? (lastY - (window.innerHeight - edge)) / 5 : 0;
      if (speed) {
        window.scrollBy(0, speed);
        update();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const move = (ev: PointerEvent) => {
      lastY = ev.clientY;
      update();
    };
    const end = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      const finish = () => {
        rows.forEach((r) => {
          r.style.transition = "";
          r.style.transform = "";
          r.style.willChange = "";
          r.style.position = "";
          r.style.zIndex = "";
        });
        const d = drag.current;
        drag.current = null;
        setDragKey(null);
        if (d && target !== d.index) onChangeRef.current(reorderItems(itemsRef.current, d.parent, d.index, target));
      };
      // settle the grabbed row into its new slot, then commit the order
      let slot = 0;
      if (target > index) for (let j = index + 1; j <= target; j++) slot += rects[j].h + (step - rects[index].h);
      else for (let j = target; j < index; j++) slot -= rects[j].h + (step - rects[index].h);
      if (reduce) return finish();
      self.style.transition = "transform 160ms cubic-bezier(.2,.8,.2,1)";
      self.style.transform = `translate3d(0, ${slot}px, 0)`;
      window.setTimeout(finish, 170);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const setTop = (i: number, patch: Partial<DraftItem>) => onChange(items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
  const moveTop = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const reorder = (parent: string | null, from: number, to: number) => {
    if (from === to) return;
    onChange(reorderItems(items, parent, from, to));
  };
  // Make a top-level link a dropdown item of the one above it (only one level of dropdown is allowed).
  const indent = (i: number) => {
    if (i === 0 || (items[i].children || []).length > 0) return;
    const parent = items[i - 1];
    const next = items.filter((_, idx) => idx !== i);
    next[i - 1] = { ...parent, children: [...(parent.children || []), { ...items[i], children: [] }] };
    onChange(next);
  };
  const outdent = (parentIdx: number, childIdx: number) => {
    const parent = items[parentIdx];
    const kids = [...(parent.children || [])];
    const [child] = kids.splice(childIdx, 1);
    const next = [...items];
    next[parentIdx] = { ...parent, children: kids };
    next.splice(parentIdx + 1, 0, child);
    onChange(next);
  };

  return (
    <ul className="space-y-2">
      {items.map((item, i) => (
        <li key={item.key} data-drag-group="top" data-drag-index={i}>
          <Row
            item={item}
            storeId={storeId}
            dragging={dragKey === item.key}
            onGripDown={startDrag(null, i, item.key)}
            onChange={(patch) => setTop(i, patch)}
            onUp={() => moveTop(i, -1)}
            onDown={() => moveTop(i, 1)}
            canUp={i > 0}
            canDown={i < items.length - 1}
            onRemove={() => onChange(items.filter((_, idx) => idx !== i))}
            extra={
              i > 0 && (item.children || []).length === 0 ? (
                <button type="button" className={`${ui.button} min-h-9 px-3 text-sm`} onClick={() => indent(i)}>
                  <CornerDownRight className="h-4 w-4" /> Put under {items[i - 1].label || "the link above"}
                </button>
              ) : null
            }
          />
          {(item.children || []).length > 0 && (
            <ul className="ml-5 mt-2 space-y-2 border-l-2 border-[#E5E0DA] pl-4 sm:ml-8">
              {(item.children || []).map((child, ci) => (
                <li key={child.key} data-drag-group={item.key} data-drag-index={ci}>
                  <Row
                    item={child}
                    storeId={storeId}
                    dragging={dragKey === child.key}
                    onGripDown={startDrag(item.key, ci, child.key)}
                    onChange={(patch) =>
                      onChange(items.map((it, idx) => (idx === i ? { ...it, children: (it.children || []).map((c, k) => (k === ci ? { ...c, ...patch } : c)) } : it)))
                    }
                    onUp={() => reorder(item.key, ci, ci - 1)}
                    onDown={() => reorder(item.key, ci, ci + 1)}
                    canUp={ci > 0}
                    canDown={ci < (item.children || []).length - 1}
                    onRemove={() => onChange(items.map((it, idx) => (idx === i ? { ...it, children: (it.children || []).filter((_, k) => k !== ci) } : it)))}
                    extra={
                      <button type="button" className={`${ui.button} min-h-9 px-3 text-sm`} onClick={() => outdent(i, ci)}>
                        <CornerUpLeft className="h-4 w-4" /> Move out of the dropdown
                      </button>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function Row({
  item,
  storeId,
  onChange,
  onUp,
  onDown,
  canUp,
  canDown,
  onRemove,
  onGripDown,
  dragging = false,
  extra,
}: {
  item: DraftItem;
  storeId: string;
  onChange: (patch: Partial<DraftItem>) => void;
  onUp: () => void;
  onDown: () => void;
  canUp: boolean;
  canDown: boolean;
  onRemove: () => void;
  onGripDown: (e: React.PointerEvent) => void;
  dragging?: boolean;
  extra?: React.ReactNode;
}) {
  const [editLink, setEditLink] = useState(false);
  const where =
    item.linkType === "custom"
      ? item.targetUrl || "No address"
      : `${TYPE_NAME[item.linkType]}${item.resolvedHref ? `: ${item.resolvedHref}` : ""}`;
  return (
    <div
      data-dragging={dragging ? "true" : "false"}
      className={`rounded-lg border bg-white transition-shadow ${
        dragging ? "relative z-10 border-[#141312] shadow-lg ring-2 ring-[#141312]/10" : "border-[#E5E0DA]"
      }`}
    >
      <div className="flex items-center gap-2 p-2 sm:p-3">
        <span
          onPointerDown={onGripDown}
          className={`flex h-10 w-8 shrink-0 touch-none select-none items-center justify-center rounded-md text-[#756D67] hover:bg-[#EDE9E5] ${
            dragging ? "cursor-grabbing" : "cursor-grab"
          }`}
          title="Drag to reorder"
          aria-hidden="true"
        >
          <GripVertical className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor={`label-${item.key}`}>
            Link name
          </label>
          <input
            id={`label-${item.key}`}
            className="block min-h-10 w-full rounded-md border border-transparent bg-transparent px-2 font-semibold hover:border-[#E5E0DA] focus:border-[#141312] focus:outline-none"
            value={item.label}
            maxLength={80}
            onChange={(e) => onChange({ label: e.target.value })}
          />
          <p className="truncate px-2 text-sm text-[#6B625D]">{where}</p>
        </div>
        <div className="flex shrink-0 items-center">
          <button type="button" aria-label="Move up" disabled={!canUp} onClick={onUp} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30">
            <ArrowUp className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Move down" disabled={!canDown} onClick={onDown} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30">
            <ArrowDown className="h-4 w-4" />
          </button>
          <button type="button" aria-label={`Remove ${item.label || "link"}`} onClick={onRemove} className="flex h-10 w-10 items-center justify-center rounded-md text-[#A32929] hover:bg-[#FBEAEA]">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {item.targetMissing && (
        <p className="flex items-start gap-2 border-t border-[#E8C46B] bg-[#FFF8E5] px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {item.missingReason || "This link points to something that is hidden or deleted. Visitors will not see it. Change the link or remove it."}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-[#EDE9E5] px-3 py-2 text-sm">
        <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 font-medium underline-offset-4 hover:underline" onClick={() => setEditLink((v) => !v)} aria-expanded={editLink}>
          {editLink ? "Done" : "Change link"}
        </button>
        <label className="inline-flex min-h-9 items-center gap-2 px-2">
          <input type="checkbox" checked={item.openInNewTab} onChange={(e) => onChange({ openInNewTab: e.target.checked })} />
          <span className="inline-flex items-center gap-1">
            Open in a new tab <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </label>
        {extra}
      </div>
      {editLink && (
        <div className="border-t border-[#EDE9E5] p-3">
          <LinkPicker
            storeId={storeId}
            valueMode="structured"
            value={
              item.linkType === "custom"
                ? { type: "custom", url: item.targetUrl || "" }
                : { type: item.linkType, id: item.targetId, url: item.resolvedHref || "", label: item.label }
            }
            onChange={(v) => {
              if (typeof v === "string") return;
              const menuLinkType: MenuLinkType =
                v.type === "post" || (v.type === "page" && !v.id)
                  ? "custom"
                  : v.type;
              onChange({
                linkType: menuLinkType,
                targetId: menuLinkType === "custom" ? null : v.id ?? null,
                targetUrl: menuLinkType === "custom" ? v.url : null,
                resolvedHref: v.url,
                targetMissing: false,
              });
            }}
          />
        </div>
      )}
    </div>
  );
}
