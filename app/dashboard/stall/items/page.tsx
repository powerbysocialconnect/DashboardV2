"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DashIcon } from "@/components/stalls/StallIcon";
import { StallItemMeter } from "@/components/stalls/StallItemMeter";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallConfirm, StallSheet } from "@/components/stalls/StallSheet";
import { StallCategoryManager } from "@/components/stalls/StallCategoryManager";
import type { StallCategoryRow } from "@/lib/stalls/categories";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import type { StallSavedItem } from "@/components/stalls/StallAddItemForm";
import { getPinActionState, getStallPlanLimits } from "@/lib/stalls/plans";
import { formatStallMoney } from "@/lib/stalls/currencies";
import { poundsToPence, stallHeadlinePrice, stallPostageLabel } from "@/lib/stalls/pricing";

type ItemsData = { items: StallSavedItem[]; itemCount: number; pinnedCount: number; categories?: StallCategoryRow[] };
type Action = "publish" | "unpublish" | "pin" | "unpin" | "sold" | "available";

const SAVED_TEXT: Record<string, string> = {
  published: "Your item is on your stall.",
  changes: "Changes saved.",
  draft: "Saved as a draft. Buyers cannot see it yet.",
};

function ItemsScreen() {
  const stall = useActiveStall();
  const currency = stall.currency ?? "GBP";
  const limits = getStallPlanLimits(stall.planName);
  const unlimited = stall.unlimitedItems === true;
  const savedText = SAVED_TEXT[useSearchParams()?.get("saved") ?? ""];
  const { data, error, reload } = useStallData<ItemsData>(stall.id, "stall-items");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    savedText ? { ok: true, text: savedText } : null
  );
  const [menuFor, setMenuFor] = useState<StallSavedItem | null>(null);
  const [deleting, setDeleting] = useState<StallSavedItem | null>(null);

  async function send(init: RequestInit, query: string, done: string) {
    setMenuFor(null);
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
      list.push({ label: "Publish", action: "publish", done: `${item.name} is on your stall.` });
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
      list.push({ label: "Pin to top of stall", action: "pin", done: `${item.name} is pinned.` });
    } else if (pinState.kind === "full") {
      list.push({
        label: "Pin to top of stall",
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

  const pinsFull = Boolean(data && limits.maxPinnedItems > 0 && data.pinnedCount >= limits.maxPinnedItems);

  return (
    <>
      <StallPageHead
        title="Items"
        badge={`${stall.name} · ${limits.shortLabel}`}
        action={
          stall.coOwner && data && !unlimited && data.itemCount >= limits.maxItems ? undefined : (
          <Link
            href={data && !unlimited && data.itemCount >= limits.maxItems ? "/dashboard/stall/plan" : "/dashboard/stall/items/new"}
            className="pc-sd-btn is-primary"
          >
            {data && !unlimited && data.itemCount >= limits.maxItems ? (
              "Get more room"
            ) : (
              <>
                <DashIcon name="plus" />
                <span>Add item</span>
              </>
            )}
          </Link>
          )
        }
      />
      <StallMessage message={message} />
      {!data ? (
        <StallLoadState error={error} onRetry={reload} />
      ) : (
        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <StallItemMeter planName={stall.planName} count={data.itemCount} unlimited={stall.unlimitedItems === true} />
            {pinsFull ? (
              <p className="pc-sd-hint" role="status">
                All {limits.maxPinnedItems} pins used. Unpin an item to pin another.
              </p>
            ) : limits.maxPinnedItems <= 0 ? (
              <p className="pc-sd-hint">Pins come with Plus.</p>
            ) : null}
          </section>
          {data.items.length === 0 ? (
            <section className="pc-sd-card">
              <h2>No items yet</h2>
              <p className="pc-sd-hint">
                Your stall shows sample items until you publish your first one. Add a photo, a title and a price to
                start.
              </p>
            </section>
          ) : (
            <ul className="pc-sd-items">
              {data.items.map((item) => {
                const draft = item.status !== "active";
                const sold = item.stock <= 0;
                const editHref = `/dashboard/stall/items/new?item=${item.id}`;
                return (
                  <li key={item.id} className="pc-sd-card pc-sd-item">
                    {item.image_url ? (
                      <img src={item.image_url} alt="" loading="lazy" />
                    ) : (
                      <span className="pc-sd-item-noimg">No photo</span>
                    )}
                    <div className="pc-sd-item-text">
                      <h2>{item.name}</h2>
                      <p>
                        <strong>{stallHeadlinePrice(Number(item.price), currency, stall.buyerProtection !== false).formattedAllIn}</strong>
                        {stall.buyerProtection !== false ? " incl. Buyer Protection" : ""}
                      </p>
                      <p className="pc-sd-hint">
                        Your price {formatStallMoney(poundsToPence(Number(item.price)), currency)},{" "}
                        {stallPostageLabel(limits.freePostageRules && item.free_postage ? 0 : Number(item.postage_price) || 0, item.item_type === "digital", currency).toLowerCase()}
                      </p>
                      <p className="pc-sd-marks">
                        {draft ? <span className="pc-sd-badge is-neutral">Draft</span> : null}
                        {sold ? <span className="pc-sd-badge is-neutral">Sold</span> : null}
                        {!draft && !sold ? <span className="pc-sd-badge is-ok">{item.stock} for sale</span> : null}
                        {item.pinned ? <span className="pc-sd-badge">Pinned</span> : null}
                        {item.category ? <span className="pc-sd-badge is-neutral">{item.category}</span> : null}
                      </p>
                    </div>
                    <div className="pc-sd-item-actions">
                      <Link href={editHref} className="pc-sd-btn" aria-label={`Edit ${item.name}`}>
                        Edit
                      </Link>
                      <button
                        type="button"
                        className="pc-sd-btn"
                        aria-haspopup="dialog"
                        aria-label={`More actions for ${item.name}`}
                        disabled={busy}
                        onClick={() => setMenuFor(item)}
                      >
                        More
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <StallSheet open={menuFor !== null} title={menuFor?.name ?? "Item"} onClose={() => setMenuFor(null)}>
        {menuFor ? (() => {
          const menu = actionsFor(menuFor);
          return (
            <ul className="pc-sd-picker">
              {menu.rows.map((row) => (
                <li key={row.action}>
                  <button
                    type="button"
                    className="pc-sd-btn"
                    disabled={row.disabled}
                    aria-describedby={row.note ? "stall-pin-limit-note" : undefined}
                    onClick={() => act(menuFor, row.action, row.done)}
                  >
                    {row.label}
                  </button>
                  {row.note ? (
                    <p id="stall-pin-limit-note" className="pc-sd-hint" role="status">
                      {row.note}
                    </p>
                  ) : null}
                </li>
              ))}
              {menu.lockedNote ? (
                <li>
                  <p className="pc-sd-hint">{menu.lockedNote}</p>
                </li>
              ) : null}
              <li>
                <button
                  type="button"
                  className="pc-sd-btn is-danger"
                  onClick={() => {
                    setDeleting(menuFor);
                    setMenuFor(null);
                  }}
                >
                  Delete
                  <DashIcon name="trash" />
                </button>
              </li>
            </ul>
          );
        })() : null}
      </StallSheet>

      <StallConfirm
        open={deleting !== null}
        title="Delete this item?"
        body={`${deleting?.name ?? "This item"} will be removed from your stall. This cannot be undone.`}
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
