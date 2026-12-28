"use client";

import { useState } from "react";
import { StallLoadState, StallMessage } from "@/components/stalls/StallDashboardShell";
import { StallProLock } from "@/components/stalls/StallProLock";
import { StallConfirm, StallSheet } from "@/components/stalls/StallSheet";
import { StallSelect } from "@/components/stalls/StallSelect";
import { StallDateTime } from "@/components/stalls/StallDateTime";
import { PromoHead, PromoMenu, PromoMultiSelect, PromoTag, promoRange } from "@/components/stalls/StallPromoUi";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { useStallSay } from "@/components/stalls/useActiveStall";

type Scope = "all" | "items" | "categories";

interface Sale {
  id: string;
  name: string;
  percent_off: number | string;
  scope: Scope;
  product_ids: string[];
  category_ids: string[];
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
}

interface SaleData {
  allowed: boolean;
  sales: Sale[];
}

interface ItemRow {
  id: string;
  name: string;
  category: string | null;
  category_id?: string | null;
}

interface Draft {
  name: string;
  percent: string;
  scope: Scope;
  productIds: string[];
  categoryIds: string[];
  starts: string;
  ends: string;
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function blank(): Draft {
  return { name: "", percent: "20", scope: "all", productIds: [], categoryIds: [], starts: toLocalInput(new Date().toISOString()), ends: "" };
}

function statusOf(s: Sale): { label: string; ok: boolean } {
  const now = Date.now();
  if (!s.is_active) return { label: "Switched off", ok: false };
  if (s.ends_at && new Date(s.ends_at).getTime() <= now) return { label: "Ended", ok: false };
  if (new Date(s.starts_at).getTime() > now) return { label: "Starts later", ok: false };
  return { label: "On now", ok: true };
}

const SCOPE_LABEL: Record<Scope, string> = { all: "Every item", items: "Chosen items", categories: "Chosen categories" };

export default function StallSalePage() {
  const say = useStallSay();
  const stall = useActiveStall();
  const { data, error, reload } = useStallData<SaleData>(stall.id, "stall-sales");
  const items = useStallData<{ items: ItemRow[] }>(stall.id, "stall-items");
  const [editing, setEditing] = useState<Sale | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(blank());
  const [deleting, setDeleting] = useState<Sale | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const categories = (() => {
    const map = new Map<string, string>();
    for (const it of items.data?.items ?? []) if (it.category_id && it.category) map.set(it.category_id, it.category);
    return [...map].map(([id, name]) => ({ id, name }));
  })();

  function open(target: Sale | "new") {
    setFormError("");
    setDraft(
      target === "new"
        ? blank()
        : {
            name: target.name,
            percent: String(Number(target.percent_off)),
            scope: target.scope,
            productIds: target.product_ids ?? [],
            categoryIds: target.category_ids ?? [],
            starts: toLocalInput(target.starts_at),
            ends: toLocalInput(target.ends_at),
          }
    );
    setEditing(target);
  }

  async function call(url: string, init: RequestInit, done: string): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const text = json.error || "We could not save this sale.";
        setFormError(text);
        setMessage({ ok: false, text });
        return false;
      }
      setMessage({ ok: true, text: done });
      await reload();
      return true;
    } catch {
      setFormError("We could not reach the server. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setFormError("");
    const body = {
      name: draft.name || say("Stall sale"),
      percent_off: Number(draft.percent),
      scope: draft.scope,
      product_ids: draft.scope === "items" ? draft.productIds : [],
      category_ids: draft.scope === "categories" ? draft.categoryIds : [],
      starts_at: draft.starts ? new Date(draft.starts).toISOString() : new Date().toISOString(),
      ends_at: draft.ends ? new Date(draft.ends).toISOString() : null,
    };
    const base = `/api/dashboard/stores/${stall.id}/stall-sales`;
    const isNew = editing === "new";
    const ok = await call(
      isNew ? base : `${base}/${(editing as Sale).id}`,
      { method: isNew ? "POST" : "PATCH", body: JSON.stringify(body) },
      say(isNew ? "Stall sale added." : "Stall sale saved.")
    );
    if (ok) setEditing(null);
  }

  const pick = (key: "productIds" | "categoryIds", id: string) =>
    setDraft((d) => ({ ...d, [key]: d[key].includes(id) ? d[key].filter((x) => x !== id) : [...d[key], id] }));

  const menu = (s: Sale) => (
    <PromoMenu
      name={s.name}
      active={s.is_active}
      busy={busy}
      onEdit={() => open(s)}
      onToggle={() =>
        void call(
          `/api/dashboard/stores/${stall.id}/stall-sales/${s.id}`,
          { method: "PATCH", body: JSON.stringify({ is_active: !s.is_active }) },
          s.is_active ? "Sale switched off." : "Sale switched on."
        )
      }
      onDelete={() => setDeleting(s)}
    />
  );

  return (
    <>
      <PromoHead title={say("Stall sale")} action={data?.allowed ? "Add sale" : undefined} onAction={() => open("new")} />
      <StallMessage message={message} />
      {!data ? (
        <StallLoadState error={error} onRetry={reload} />
      ) : !data.allowed ? (
        <StallProLock
          title={say("Stall sales come with Pro")}
          body={say("Run a timed sale across your whole stall, chosen items or categories. Buyers see the old price crossed out and a sale badge. Sale prices on single items stay on Plus.")}
        />
      ) : data.sales.length === 0 ? (
        <section className="pc-owner-card pc-owner-promo-empty">
          <h2>No sales yet</h2>
          <p>
            Pick a percentage and a start and end time. Items in the sale show the old price crossed out and a sale{" "}
            {say("badge on your stall,")} and checkout charges the sale price.
          </p>
        </section>
      ) : (
        <>
          <section className="pc-owner-card pc-owner-table-card pc-owner-promo-card">
            <table className="pc-owner-table pc-owner-promo-table is-sales">
              <thead>
                <tr>
                  <th className="c-name">Sale</th>
                  <th>Discount</th>
                  <th>Applies to</th>
                  <th className="c-dates">Dates</th>
                  <th>Status</th>
                  <th className="c-more">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.sales.map((s) => {
                  const st = statusOf(s);
                  return (
                    <tr key={s.id}>
                      <td className="c-name">{s.name}</td>
                      <td>{Number(s.percent_off)}% off</td>
                      <td>{SCOPE_LABEL[s.scope]}</td>
                      <td className="c-dates">{promoRange(s.starts_at, s.ends_at)}</td>
                      <td>
                        <PromoTag live={st.ok}>{st.label}</PromoTag>
                      </td>
                      <td className="c-more">{menu(s)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
          <ul className="pc-owner-pcards">
            {data.sales.map((s) => {
              const st = statusOf(s);
              return (
                <li key={s.id}>
                  <div className="pc-owner-pcard-top">
                    <strong>{s.name}</strong>
                    <PromoTag live={st.ok}>{st.label}</PromoTag>
                    {menu(s)}
                  </div>
                  <p className="pc-owner-pcard-deal">
                    {Number(s.percent_off)}% off &middot; {SCOPE_LABEL[s.scope]}
                  </p>
                  <p>{promoRange(s.starts_at, s.ends_at)}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <StallSheet
        variant="panel"
        open={editing !== null}
        title={editing === "new" ? say("Add a stall sale") : say("Edit stall sale")}
        onClose={() => setEditing(null)}
      >
        <form
          className="pc-owner-panel-body pc-owner-promo-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="pc-owner-flabel">
            Sale name
            <input
              className="pc-owner-input"
              autoComplete="off"
              value={draft.name}
              maxLength={80}
              placeholder="Summer clear-out"
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </label>
          <label className="pc-owner-flabel">
            Percent off (1 to 90)
            <input
              className="pc-owner-input"
              inputMode="decimal"
              autoComplete="off"
              required
              value={draft.percent}
              onChange={(e) => setDraft({ ...draft, percent: e.target.value })}
            />
          </label>
          <div className="pc-owner-flabel">
            <span id="sd-sale-scope">Applies to</span>
            <StallSelect
              labelledBy="sd-sale-scope"
              value={draft.scope}
              onChange={(v) => setDraft({ ...draft, scope: v as Scope })}
              options={[
                { value: "all", label: "Every item" },
                { value: "items", label: "Chosen items" },
                { value: "categories", label: "Chosen categories" },
              ]}
            />
          </div>
          {draft.scope === "items" ? (
            <div className="pc-owner-flabel">
              <span id="sd-sale-items">Items in the sale</span>
              <PromoMultiSelect
                labelledBy="sd-sale-items"
                options={items.data?.items ?? []}
                selected={draft.productIds}
                onToggle={(id) => pick("productIds", id)}
                placeholder="Choose items"
                emptyText="Add items first."
              />
            </div>
          ) : null}
          {draft.scope === "categories" ? (
            <div className="pc-owner-flabel">
              <span id="sd-sale-categories">Categories in the sale</span>
              <PromoMultiSelect
                labelledBy="sd-sale-categories"
                options={categories}
                selected={draft.categoryIds}
                onToggle={(id) => pick("categoryIds", id)}
                placeholder="Choose categories"
                emptyText="Give an item a category first."
              />
            </div>
          ) : null}
          <div className="pc-owner-flabel">
            <span id="sd-sale-starts">Starts</span>
            <StallDateTime compact labelledBy="sd-sale-starts" value={draft.starts} onChange={(v) => setDraft({ ...draft, starts: v })} />
          </div>
          <div className="pc-owner-flabel">
            <span id="sd-sale-ends">Ends, optional</span>
            <StallDateTime
              compact
              labelledBy="sd-sale-ends"
              optional
              defaultTime="23:59"
              placeholder="No end"
              value={draft.ends}
              onChange={(v) => setDraft({ ...draft, ends: v })}
            />
          </div>
          {formError ? (
            <p className="pc-owner-error" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="pc-owner-panel-actions">
            <button type="submit" className="pc-owner-btn is-primary" disabled={busy}>
              {busy ? "Saving..." : "Save sale"}
            </button>
          </div>
        </form>
      </StallSheet>

      <StallConfirm
        open={deleting !== null}
        title="Delete this sale?"
        body={`${deleting?.name ?? "This sale"} ends at once and prices go back to normal.`}
        confirmLabel="Delete sale"
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          void call(`/api/dashboard/stores/${stall.id}/stall-sales/${deleting.id}`, { method: "DELETE" }, "Sale deleted.").then(() => setDeleting(null));
        }}
      />
    </>
  );
}
