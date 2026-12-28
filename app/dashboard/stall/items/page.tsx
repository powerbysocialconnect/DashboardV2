"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Ellipsis, Pin, Plus, Search } from "lucide-react";
import { DashIcon } from "@/components/stalls/StallIcon";
import {
  ADMIN_ICON,
  AdminDropdown,
  AdminMenu,
  AdminMenuItem,
  AdminMenuLink,
  AdminMenuSeparator,
  type AdminOption,
} from "@/components/stalls/StallAdminMenu";
import { StallItemMeter } from "@/components/stalls/StallItemMeter";
import { OwnerThumb } from "@/components/stalls/OwnerThumb";
import { StallLoadState, StallMessage } from "@/components/stalls/StallDashboardShell";
import { StallConfirm } from "@/components/stalls/StallSheet";
import { StallCategoryManager } from "@/components/stalls/StallCategoryManager";
import { buildStallCategoryTree, stallItemMatchesCategoryFilter, type StallCategoryRow } from "@/lib/stalls/categories";
import { useActiveStall, useStallData, useStallSay } from "@/components/stalls/useActiveStall";
import type { StallSavedItem } from "@/components/stalls/StallAddItemForm";
import { getPinActionState, itemLimitsFor } from "@/lib/stalls/plans";
import { formatStallMoney } from "@/lib/stalls/currencies";
import { poundsToPence } from "@/lib/stalls/pricing";
import { LOW_STOCK } from "@/lib/stalls/itemState";

type ItemsData = { items: StallSavedItem[]; itemCount: number; pinnedCount: number; categories?: StallCategoryRow[] };
type Action = "publish" | "unpublish" | "pin" | "unpin" | "sold" | "available";

const SAVED_TEXT: Record<string, string> = {
  published: "Your item is on your stall.",
  changes: "Changes saved.",
  draft: "Saved as a draft. Buyers cannot see it yet.",
};

const STATUS_OPTIONS: AdminOption[] = [
  { value: "all", label: "Status" },
  { value: "on-sale", label: "On sale" },
  { value: "draft", label: "Draft" },
  { value: "sold", label: "Sold" },
];

const SORT_OPTIONS: AdminOption[] = [
  { value: "pinned", label: "Pinned first" },
  { value: "newest", label: "Newest first" },
  { value: "name", label: "Name A to Z" },
  { value: "price-low", label: "Price: low to high" },
  { value: "price-high", label: "Price: high to low" },
];

const PAGE_SIZES: AdminOption[] = [10, 25, 50].map((n) => ({ value: String(n), label: String(n) }));


type ItemState = "on-sale" | "draft" | "sold";
/** A draft is a draft even when it has no stock left. */
const stateOf = (item: StallSavedItem): ItemState => (item.status !== "active" ? "draft" : item.stock <= 0 ? "sold" : "on-sale");
const STATE_LABEL: Record<ItemState, string> = { "on-sale": "On sale", draft: "Draft", sold: "Sold" };

function StatusTag({ state }: { state: ItemState }) {
  return (
    <span className={`pc-owner-tag is-${state}`}>
      <i aria-hidden="true" />
      {STATE_LABEL[state]}
    </span>
  );
}

function ItemsScreen() {
  const stall = useActiveStall();
  const say = useStallSay();
  const currency = stall.currency ?? "GBP";
  const limits = itemLimitsFor(stall.planName, stall.itemRoom);
  const unlimited = stall.unlimitedItems === true;
  const params = useSearchParams();
  const savedRaw = SAVED_TEXT[params?.get("saved") ?? ""];
  const savedText = savedRaw ? say(savedRaw) : savedRaw;
  const { data, error, reload } = useStallData<ItemsData>(stall.id, "stall-items");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    savedText ? { ok: true, text: savedText } : null
  );
  const [deleting, setDeleting] = useState<StallSavedItem | null>(null);
  const [confirmRemoveDemo, setConfirmRemoveDemo] = useState(false);
  const [removingDemo, setRemovingDemo] = useState(false);
  const [query, setQuery] = useState(params?.get("q") ?? "");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("pinned");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const searchRef = useRef<HTMLInputElement>(null);

  // The top bar sends a search here (?q=) or asks for the search field to be focused (?focus=1).
  const urlQuery = params?.get("q");
  useEffect(() => {
    if (urlQuery !== null && urlQuery !== undefined) setQuery(urlQuery);
  }, [urlQuery]);
  const wantsFocus = params?.get("focus") === "1";
  useEffect(() => {
    if (wantsFocus) searchRef.current?.focus();
  }, [wantsFocus, data]);

  async function send(init: RequestInit, query: string, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-items${query}`, init);
      const json = await res.json().catch(() => ({}));
      if (res.ok) await reload();
      setMessage({ ok: res.ok, text: res.ok ? done : json.error || "That did not work. Please try again." });
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Nothing was changed." });
    } finally {
      setBusy(false);
    }
  }

  const act = (item: StallSavedItem, action: Action, done: string) =>
    void send(
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id, action }),
      },
      "",
      done
    );

  function actionsFor(item: StallSavedItem) {
    const draft = item.status !== "active";
    const sold = item.stock <= 0;
    const list: Array<{ label: string; action: Action; done: string; disabled?: boolean; note?: string }> = [];
    if (draft && item.item_type !== "digital")
      list.push({ label: "Publish", action: "publish", done: `${item.name} ${say("is on your stall.")}` });
    if (!draft && !sold) list.push({ label: "Mark as sold", action: "sold", done: `${item.name} is marked as sold.` });
    if (sold) list.push({ label: "Put back on sale", action: "available", done: `${item.name} is for sale again.` });
    if (!draft) list.push({ label: "Move to drafts", action: "unpublish", done: `${item.name} is a draft now.` });
    const pinState = getPinActionState({
      pinned: item.pinned === true,
      maxPinnedItems: limits.maxPinnedItems,
      pinnedCount: data?.pinnedCount ?? 0,
    });
    if (pinState.kind === "unpin") {
      list.push({ label: "Unpin", action: "unpin", done: "Pin removed." });
    } else if (pinState.kind === "can_pin") {
      list.push({ label: say("Pin to top of stall"), action: "pin", done: `${item.name} is pinned.` });
    } else if (pinState.kind === "full") {
      list.push({
        label: say("Pin to top of stall"),
        action: "pin",
        done: `${item.name} is pinned.`,
        disabled: true,
        note: pinState.note,
      });
    }
    return {
      rows: list,
      lockedNote: pinState.kind === "locked" ? pinState.note : null,
    };
  }

  const categoryTree = useMemo(() => buildStallCategoryTree(data?.categories ?? []), [data?.categories]);
  const categoryOptions = useMemo<AdminOption[]>(() => {
    const options: AdminOption[] = [{ value: "all", label: "Category" }];
    for (const node of categoryTree) {
      options.push({ value: node.id, label: node.name });
      for (const child of node.children) options.push({ value: child.id, label: `${node.name} / ${child.name}` });
    }
    return options;
  }, [categoryTree]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = (data?.items ?? []).filter((item) => {
      if (needle && !`${item.name} ${item.category ?? ""}`.toLowerCase().includes(needle)) return false;
      if (status !== "all" && stateOf(item) !== status) return false;
      return stallItemMatchesCategoryFilter({ category: item.category, categoryId: item.category_id }, category, categoryTree);
    });
    const byDate = (item: StallSavedItem) => Date.parse(item.created_at ?? "") || 0;
    const sorted = [...rows];
    if (sort === "pinned") sorted.sort((a, b) => Number(b.pinned === true) - Number(a.pinned === true));
    else if (sort === "newest") sorted.sort((a, b) => byDate(b) - byDate(a));
    else if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "price-low") sorted.sort((a, b) => Number(a.price) - Number(b.price));
    else if (sort === "price-high") sorted.sort((a, b) => Number(b.price) - Number(a.price));
    return sorted;
  }, [data?.items, query, status, category, sort, categoryTree]);

  const total = filtered.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pageCount);
  const first = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const last = Math.min(total, current * pageSize);
  const visibleRows = filtered.slice((current - 1) * pageSize, current * pageSize);
  const filtering = query.trim() !== "" || status !== "all" || category !== "all";
  function clearFilters() {
    setQuery("");
    setStatus("all");
    setCategory("all");
    setPage(1);
  }
  const pageNumbers = Array.from({ length: pageCount }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === pageCount || Math.abs(n - current) <= 1
  );

  const pinsFull = Boolean(data && limits.maxPinnedItems > 0 && data.pinnedCount >= limits.maxPinnedItems);

  const atLimit = Boolean(data && !unlimited && data.itemCount >= limits.maxItems);
  const demoItemCount = (data?.items ?? []).filter((item) => (item as StallSavedItem & { is_demo?: boolean }).is_demo === true).length;

  async function removeDemoItems() {
    setRemovingDemo(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/demo-products`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        await reload();
        setMessage({
          ok: true,
          text: json.removedCount ? `Removed ${json.removedCount} sample item${json.removedCount === 1 ? "" : "s"}.` : "No sample items left to remove.",
        });
      } else {
        setMessage({ ok: false, text: json.error || "Could not remove sample items." });
      }
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Nothing was changed." });
    } finally {
      setRemovingDemo(false);
      setConfirmRemoveDemo(false);
    }
  }

  function rowMenu(item: StallSavedItem) {
    const menu = actionsFor(item);
    const by = (action: Action) => menu.rows.find((row) => row.action === action);
    const editHref = `/dashboard/stall/items/new?item=${item.id}`;
    const toggles = [by("pin") ?? by("unpin"), by("sold") ?? by("available"), by("unpublish") ?? by("publish")];
    return (
      <AdminMenu
        label={`Actions for ${item.name}`}
        trigger={
          <button type="button" className="pc-owner-icon-btn is-quiet" aria-label={`Actions for ${item.name}`} disabled={busy}>
            <Ellipsis {...ADMIN_ICON} aria-hidden="true" />
          </button>
        }
      >
        <AdminMenuLink href={editHref}>Edit</AdminMenuLink>
        {toggles.map((row) =>
          row ? (
            <AdminMenuItem key={row.action} disabled={row.disabled} title={row.disabled ? row.note : undefined} onSelect={() => act(item, row.action, row.done)}>
              {row.label}
            </AdminMenuItem>
          ) : null
        )}
        {stall.url ? (
          <AdminMenuLink href={stall.url} external>
            {say("View on stall")}
          </AdminMenuLink>
        ) : null}
        {menu.lockedNote ? <p className="pc-owner-menu-note">{menu.lockedNote}</p> : null}
        <AdminMenuSeparator />
        <AdminMenuItem danger onSelect={() => setDeleting(item)}>
          Delete
        </AdminMenuItem>
      </AdminMenu>
    );
  }

  return (
    <>
      <div className="pc-owner-head">
        <div className="pc-owner-head-text">
          <h1>Items</h1>
          <StallItemMeter
            variant="head"
            planName={stall.planName}
            count={data?.itemCount ?? 0}
            unlimited={unlimited}
            room={stall.itemRoom}
            loading={!data}
          />
        </div>
        <div className="flex items-center gap-2">
          {demoItemCount > 0 ? (
            <button
              type="button"
              className="pc-owner-btn"
              disabled={busy || removingDemo}
              onClick={() => setConfirmRemoveDemo(true)}
            >
              Remove sample items ({demoItemCount})
            </button>
          ) : null}
          {stall.itemRoom && atLimit ? (
            // No stall plan to move to here: only the owner can make room, with a bigger Store plan.
            <button type="button" className="pc-owner-btn is-primary" disabled aria-describedby="items-full">
              <Plus {...ADMIN_ICON} aria-hidden="true" />
              <span>Add item</span>
            </button>
          ) : stall.coOwner && atLimit ? null : (
            <Link
              href={atLimit ? "/dashboard/stall/plan" : "/dashboard/stall/items/new"}
              className="pc-owner-btn is-primary"
            >
              {atLimit ? (
                "Get more room"
              ) : (
                <>
                  <Plus {...ADMIN_ICON} aria-hidden="true" />
                  <span>Add item</span>
                </>
              )}
            </Link>
          )}
        </div>
      </div>
      <StallMessage message={message} />
      {stall.itemRoom && atLimit ? (
        <p id="items-full" className="pc-sd-message is-error">
          {say("Your stall is full")} ({limits.maxItems} items). Delete an item or ask the store owner to move up a
          Store plan to add more.
        </p>
      ) : null}
      {!data ? (
        <StallLoadState error={error} onRetry={reload} />
      ) : data.items.length === 0 ? (
        <section className="pc-owner-card pc-owner-empty">
          <h2>No items yet</h2>
          <p>{say("Your stall shows sample items until you publish your first one. Add a photo, a title and a price to start.")}</p>
        </section>
      ) : (
        <>
          {pinsFull ? (
            <p className="pc-owner-note" role="status">
              All {limits.maxPinnedItems} pins used. Unpin an item to pin another.
            </p>
          ) : limits.maxPinnedItems <= 0 && !stall.itemRoom ? (
            <p className="pc-owner-note">Pins come with Plus.</p>
          ) : null}
          <section className="pc-owner-card pc-owner-table-card" aria-label="Items">
            <div className="pc-owner-toolbar">
              <label className="pc-owner-field">
                <Search {...ADMIN_ICON} size={16} aria-hidden="true" />
                <input
                  ref={searchRef}
                  id="pc-owner-items-search"
                  type="search"
                  placeholder="Search items"
                  aria-label="Search items"
                  value={query}
                  autoComplete="off"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <div className="pc-owner-filters">
                <AdminDropdown label="Status" value={status} options={STATUS_OPTIONS} onChange={(v) => { setStatus(v); setPage(1); }} />
                <AdminDropdown label="Category" value={category} options={categoryOptions} onChange={(v) => { setCategory(v); setPage(1); }} />
                <AdminDropdown label="Sort" value={sort} options={SORT_OPTIONS} onChange={(v) => { setSort(v); setPage(1); }} />
              </div>
            </div>
            <p className="pc-owner-results is-phone" aria-live="polite">
              {filtering
                ? `${total} ${total === 1 ? "item" : "items"} found`
                : `Results ${first}\u2013${last} of ${total}`}
            </p>
            {total === 0 ? (
              <div className="pc-owner-empty is-inline">
                <h2>No items match</h2>
                <p>Try a different word or clear the filters.</p>
                <button type="button" className="pc-owner-btn" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              <table className="pc-owner-table">
                <thead>
                  <tr>
                    <th className="c-item">Item</th>
                    <th className="c-cat">Category</th>
                    <th className="c-stock">Stock</th>
                    <th className="c-price">Price</th>
                    <th className="c-status">Status</th>
                    <th className="c-action">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((item) => {
                    const state = stateOf(item);
                    return (
                      <tr key={item.id}>
                        <td className="c-item">
                          <OwnerThumb src={item.image_url} />
                          <span className="pc-owner-item-text">
                            <span className="pc-owner-item-name">
                              <Link href={`/dashboard/stall/items/new?item=${item.id}`}>{item.name}</Link>
                              {item.pinned ? <Pin {...ADMIN_ICON} size={14} aria-label="Pinned" /> : null}
                            </span>
                            <span className="pc-owner-item-cat">{item.category || "No category"}</span>
                          </span>
                        </td>
                        <td className="c-cat">{item.category || "None"}</td>
                        <td className="c-stock">
                          {state === "sold" ? (
                            <strong>Sold</strong>
                          ) : (
                            <>
                              <strong>{item.stock} left</strong>
                              {state === "on-sale" && item.stock <= LOW_STOCK ? <em className="pc-owner-low">Low stock</em> : null}
                            </>
                          )}
                        </td>
                        <td className="c-price">{formatStallMoney(poundsToPence(Number(item.price)), currency)}</td>
                        <td className="c-status">
                          <StatusTag state={state} />
                          {(item as StallSavedItem & { is_demo?: boolean }).is_demo ? (
                            <span className="pc-owner-tag is-draft" style={{ marginLeft: 6 }}>Sample</span>
                          ) : null}
                        </td>
                        <td className="c-action">{rowMenu(item)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {total > 0 ? (
              <footer className="pc-owner-foot">
                <p className="pc-owner-results is-desktop">
                  {filtering ? `${total} ${total === 1 ? "item" : "items"} found` : `Results ${first}\u2013${last} of ${total}`}
                </p>
                <AdminDropdown
                  label="Rows per page"
                  value={String(pageSize)}
                  options={PAGE_SIZES}
                  onChange={(v) => {
                    setPageSize(Number(v));
                    setPage(1);
                  }}
                  className="pc-owner-rows"
                />
                <nav className="pc-owner-pager" aria-label="Pages">
                  <button type="button" className="pc-owner-btn is-small" disabled={current <= 1} onClick={() => setPage(current - 1)}>
                    <ArrowLeft {...ADMIN_ICON} size={14} aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <span className="pc-owner-pages">
                    {pageNumbers.map((n, i) => (
                      <span key={n} className="pc-owner-pages-item">
                        {i > 0 && n - pageNumbers[i - 1] > 1 ? <span aria-hidden="true">...</span> : null}
                        <button
                          type="button"
                          className={`pc-owner-btn is-small is-square${n === current ? " is-current" : ""}`}
                          aria-current={n === current ? "page" : undefined}
                          aria-label={`Page ${n}`}
                          onClick={() => setPage(n)}
                        >
                          {n}
                        </button>
                      </span>
                    ))}
                  </span>
                  <span className="pc-owner-pages-phone">
                    Page {current} of {pageCount}
                  </span>
                  <button type="button" className="pc-owner-btn is-small" disabled={current >= pageCount} onClick={() => setPage(current + 1)}>
                    <span>Next</span>
                    <ArrowRight {...ADMIN_ICON} size={14} aria-hidden="true" />
                  </button>
                </nav>
              </footer>
            ) : null}
          </section>
        </>
      )}

      <StallConfirm
        open={confirmRemoveDemo}
        title="Remove sample items?"
        body={`This removes ${demoItemCount} untouched sample item${demoItemCount === 1 ? "" : "s"}. Any item you edited or added yourself stays untouched.`}
        confirmLabel={removingDemo ? "Removing..." : "Remove sample items"}
        onClose={() => setConfirmRemoveDemo(false)}
        onConfirm={() => {
          void removeDemoItems();
        }}
      />

      <StallConfirm
        open={deleting !== null}
        title="Delete this item?"
        body={`${deleting?.name ?? "This item"} ${say("will be removed from your stall.")} This cannot be undone.`}
        confirmLabel="Delete item"
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) void send({ method: "DELETE" }, `?itemId=${deleting.id}`, `${deleting.name} was deleted.`);
        }}
      />

      {data ? (
        <StallCategoryManager
          storeId={stall.id}
          categories={data.categories ?? []}
          onChanged={reload}
        />
      ) : null}
    </>
  );
}

export default function StallItemsPage() {
  return (
    <Suspense fallback={null}>
      <ItemsScreen />
    </Suspense>
  );
}
