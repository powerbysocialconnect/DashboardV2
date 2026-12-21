"use client";

import { useState } from "react";
import { DashIcon } from "@/components/stalls/StallIcon";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallProLock } from "@/components/stalls/StallProLock";
import { StallConfirm, StallSheet } from "@/components/stalls/StallSheet";
import { StallSelect } from "@/components/stalls/StallSelect";
import { StallDateTime } from "@/components/stalls/StallDateTime";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { getStallPlanLimits } from "@/lib/stalls/plans";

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

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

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
  const stall = useActiveStall();
  const { data, error, reload } = useStallData<SaleData>(stall.id, "stall-sales");
  const items = useStallData<{ items: ItemRow[] }>(stall.id, "stall-items");
  const [editing, setEditing] = useState<Sale | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(blank());
  const [deleting, setDeleting] = useState<Sale | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const badge = `${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`;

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
      name: draft.name || "Stall sale",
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
      isNew ? "Stall sale added." : "Stall sale saved."
    );
    if (ok) setEditing(null);
  }

  const pick = (key: "productIds" | "categoryIds", id: string) =>
    setDraft((d) => ({ ...d, [key]: d[key].includes(id) ? d[key].filter((x) => x !== id) : [...d[key], id] }));

  return (
    <>
      <StallPageHead
        title="Stall sale"
        badge={badge}
        action={
          data?.allowed ? (
            <button type="button" className="pc-sd-btn is-primary" onClick={() => open("new")}>
              <DashIcon name="plus" />
              <span>Add sale</span>
            </button>
          ) : undefined
        }
      />
      <StallMessage message={message} />
      {!data ? (
        <StallLoadState error={error} onRetry={reload} />
      ) : !data.allowed ? (
        <StallProLock
          title="Stall sales come with Pro"
          body="Run a timed sale across your whole stall, chosen items or categories. Buyers see the old price crossed out and a sale badge. Sale prices on single items stay on Plus."
        />
      ) : data.sales.length === 0 ? (
        <section className="pc-sd-card">
          <h2>No sales yet</h2>
          <p className="pc-sd-hint">
            Pick a percentage and a start and end time. Items in the sale show the old price crossed out and a sale
            badge on your stall, and checkout charges the sale price.
          </p>
        </section>
      ) : (
        <div>
          {data.sales.map((s) => {
            const st = statusOf(s);
            return (
              <section key={s.id} className="pc-sd-card pc-sd-record">
                <div className="pc-sd-record-text">
                  <h2>{s.name}</h2>
                  <p>
                    <strong>{Number(s.percent_off)}% off</strong>, {SCOPE_LABEL[s.scope].toLowerCase()}
                  </p>
                  <p className="pc-sd-hint">
                    From {dateLabel(s.starts_at)}
                    {s.ends_at ? `, until ${dateLabel(s.ends_at)}` : ", no end date"}
                  </p>
                  <p className="pc-sd-marks">
                    <span className={`pc-sd-badge ${st.ok ? "is-ok" : "is-neutral"}`}>{st.label}</span>
                  </p>
                </div>
                <div className="pc-sd-item-actions">
                  <button
                    type="button"
                    className="pc-sd-btn"
                    disabled={busy}
                    onClick={() =>
                      void call(
                        `/api/dashboard/stores/${stall.id}/stall-sales/${s.id}`,
                        { method: "PATCH", body: JSON.stringify({ is_active: !s.is_active }) },
                        s.is_active ? "Sale switched off." : "Sale switched on."
                      )
                    }
                  >
                    {s.is_active ? "Switch off" : "Switch on"}
                  </button>
                  <button type="button" className="pc-sd-btn" onClick={() => open(s)} aria-label={`Edit ${s.name}`}>
                    Edit
                  </button>
                  <button type="button" className="pc-sd-btn is-danger" onClick={() => setDeleting(s)} aria-label={`Delete ${s.name}`}>
                    <DashIcon name="trash" />
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <StallSheet open={editing !== null} title={editing === "new" ? "Add a stall sale" : "Edit stall sale"} onClose={() => setEditing(null)}>
        <form
          className="pc-sd-group"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="pc-sd-field">
            <span>Sale name</span>
            <input value={draft.name} maxLength={80} placeholder="Summer clear-out" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <div className="pc-sd-field-pair">
            <label className="pc-sd-field">
              <span>Percent off (1 to 90)</span>
              <input inputMode="decimal" required value={draft.percent} onChange={(e) => setDraft({ ...draft, percent: e.target.value })} />
            </label>
            <div className="pc-sd-field">
              <span id="sd-sale-scope">What is on sale</span>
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
          </div>
          {draft.scope === "items" ? (
            <fieldset className="pc-sd-field">
              <span>Items in the sale</span>
              <div className="pc-sd-scope-list">
                {(items.data?.items ?? []).length === 0 ? <p className="pc-sd-hint">Add items first.</p> : null}
                {(items.data?.items ?? []).map((it) => (
                  <label key={it.id}>
                    <input type="checkbox" checked={draft.productIds.includes(it.id)} onChange={() => pick("productIds", it.id)} />
                    {it.name}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          {draft.scope === "categories" ? (
            <fieldset className="pc-sd-field">
              <span>Categories in the sale</span>
              <div className="pc-sd-scope-list">
                {categories.length === 0 ? <p className="pc-sd-hint">Give an item a category first.</p> : null}
                {categories.map((c) => (
                  <label key={c.id}>
                    <input type="checkbox" checked={draft.categoryIds.includes(c.id)} onChange={() => pick("categoryIds", c.id)} />
                    {c.name}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          <div className="pc-sd-field-pair">
            <div className="pc-sd-field">
              <span id="sd-sale-starts">Starts</span>
              <StallDateTime labelledBy="sd-sale-starts" value={draft.starts} onChange={(v) => setDraft({ ...draft, starts: v })} />
            </div>
            <div className="pc-sd-field">
              <span id="sd-sale-ends">Ends, optional</span>
              <StallDateTime
                labelledBy="sd-sale-ends"
                optional
                placeholder="No end"
                value={draft.ends}
                onChange={(v) => setDraft({ ...draft, ends: v })}
              />
            </div>
          </div>
          {formError ? (
            <p className="pc-sd-message is-error" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="pc-sd-sheet-actions">
            <button type="button" className="pc-sd-btn" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="submit" className="pc-sd-btn is-primary" disabled={busy}>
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
