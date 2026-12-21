"use client";

import { useState } from "react";
import { DashIcon } from "@/components/stalls/StallIcon";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallProLock } from "@/components/stalls/StallProLock";
import { StallConfirm, StallSheet } from "@/components/stalls/StallSheet";
import { StallSelect } from "@/components/stalls/StallSelect";
import { StallDateTime } from "@/components/stalls/StallDateTime";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { currencySymbol, type StallCurrency } from "@/lib/stalls/currencies";
import { getStallPlanLimits } from "@/lib/stalls/plans";

interface Discount {
  id: string;
  code: string;
  description: string | null;
  type: "percentage" | "fixed" | "fixed_amount";
  value: number | string;
  min_order_amount: number | string | null;
  max_uses: number | null;
  uses_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
}

interface DiscountData {
  allowed: boolean;
  currency: string;
  discounts: Discount[];
}

interface Draft {
  code: string;
  description: string;
  type: "percentage" | "fixed";
  value: string;
  minSpend: string;
  maxUses: string;
  expires: string;
}

const EMPTY: Draft = { code: "", description: "", type: "percentage", value: "10", minSpend: "", maxUses: "", expires: "" };

/** An ISO time as the value a datetime-local field wants (local time, no seconds). */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function dateLabel(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function valueLabel(d: Discount, symbol: string) {
  const v = Number(d.value);
  return d.type === "percentage" ? `${v}% off` : `${symbol}${v.toFixed(2)} off`;
}

function statusOf(d: Discount): { label: string; tone: "ok" | "neutral" } {
  if (!d.is_active) return { label: "Switched off", tone: "neutral" };
  if (d.expires_at && new Date(d.expires_at).getTime() <= Date.now()) return { label: "Expired", tone: "neutral" };
  if (d.starts_at && new Date(d.starts_at).getTime() > Date.now()) return { label: "Starts later", tone: "neutral" };
  if (d.max_uses !== null && d.uses_count >= d.max_uses) return { label: "Fully used", tone: "neutral" };
  return { label: "Live", tone: "ok" };
}

export default function StallDiscountsPage() {
  const stall = useActiveStall();
  const { data, error, reload } = useStallData<DiscountData>(stall.id, "stall-discounts");
  const [editing, setEditing] = useState<Discount | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [deleting, setDeleting] = useState<Discount | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const badge = `${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`;
  const currency = (data?.currency || stall.currency || "GBP") as StallCurrency;
  const symbol = currencySymbol(currency);

  function open(target: Discount | "new") {
    setFormError("");
    if (target === "new") setDraft(EMPTY);
    else {
      setDraft({
        code: target.code,
        description: target.description ?? "",
        type: target.type === "percentage" ? "percentage" : "fixed",
        value: String(Number(target.value)),
        minSpend: target.min_order_amount !== null ? String(Number(target.min_order_amount)) : "",
        maxUses: target.max_uses !== null ? String(target.max_uses) : "",
        expires: toLocalInput(target.expires_at),
      });
    }
    setEditing(target);
  }

  async function call(url: string, init: RequestInit, done: string): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const text = json.error || "We could not save this discount code.";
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
      code: draft.code,
      description: draft.description,
      type: draft.type,
      value: draft.value,
      min_order_amount: draft.minSpend === "" ? null : draft.minSpend,
      max_uses: draft.maxUses === "" ? null : Number(draft.maxUses),
      expires_at: draft.expires ? new Date(draft.expires).toISOString() : null,
    };
    const base = `/api/dashboard/stores/${stall.id}/stall-discounts`;
    const isNew = editing === "new";
    const ok = await call(
      isNew ? base : `${base}/${(editing as Discount).id}`,
      { method: isNew ? "POST" : "PATCH", body: JSON.stringify(body) },
      isNew ? "Discount code added." : "Discount code saved."
    );
    if (ok) setEditing(null);
  }

  async function toggle(d: Discount) {
    setMessage(null);
    const ok = await call(
      `/api/dashboard/stores/${stall.id}/stall-discounts/${d.id}`,
      { method: "PATCH", body: JSON.stringify({ is_active: !d.is_active }) },
      d.is_active ? `${d.code} is switched off.` : `${d.code} is switched on.`
    );
    if (!ok) setMessage({ ok: false, text: "We could not change this code. Try again." });
  }

  return (
    <>
      <StallPageHead
        title="Discount codes"
        badge={badge}
        action={
          data?.allowed ? (
            <button type="button" className="pc-sd-btn is-primary" onClick={() => open("new")}>
              <DashIcon name="plus" />
              <span>Add code</span>
            </button>
          ) : undefined
        }
      />
      <StallMessage message={message} />
      {!data ? (
        <StallLoadState error={error} onRetry={reload} />
      ) : !data.allowed ? (
        <StallProLock
          title="Discount codes come with Pro"
          body="Give buyers a code at the cart, with an expiry date, a usage limit and a minimum spend. Codes you made before stay saved and switch back on when you upgrade."
        />
      ) : data.discounts.length === 0 ? (
        <section className="pc-sd-card">
          <h2>No discount codes yet</h2>
          <p className="pc-sd-hint">
            Add a code and share it with your buyers. They type it in at the cart, and the discount comes off the
            item total. Codes cannot be used on an item bought through an accepted offer.
          </p>
        </section>
      ) : (
        <div>
          {data.discounts.map((d) => {
            const status = statusOf(d);
            return (
              <section key={d.id} className="pc-sd-card pc-sd-record">
                <div className="pc-sd-record-text">
                  <h2 className="pc-sd-code">{d.code}</h2>
                  <p>
                    <strong>{valueLabel(d, symbol)}</strong>
                    {d.min_order_amount !== null && Number(d.min_order_amount) > 0
                      ? `, spend ${symbol}${Number(d.min_order_amount).toFixed(2)} or more`
                      : ""}
                  </p>
                  <p className="pc-sd-hint">
                    Used {d.uses_count}
                    {d.max_uses !== null ? ` of ${d.max_uses}` : " times"}
                    {d.expires_at ? `, ends ${dateLabel(d.expires_at)}` : ", no end date"}
                  </p>
                  <p className="pc-sd-marks">
                    <span className={`pc-sd-badge ${status.tone === "ok" ? "is-ok" : "is-neutral"}`}>{status.label}</span>
                  </p>
                </div>
                <div className="pc-sd-item-actions">
                  <button type="button" className="pc-sd-btn" disabled={busy} onClick={() => void toggle(d)}>
                    {d.is_active ? "Switch off" : "Switch on"}
                  </button>
                  <button type="button" className="pc-sd-btn" onClick={() => open(d)} aria-label={`Edit ${d.code}`}>
                    Edit
                  </button>
                  <button type="button" className="pc-sd-btn is-danger" onClick={() => setDeleting(d)} aria-label={`Delete ${d.code}`}>
                    <DashIcon name="trash" />
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <StallSheet open={editing !== null} title={editing === "new" ? "Add a discount code" : "Edit discount code"} onClose={() => setEditing(null)}>
        <form
          className="pc-sd-group"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="pc-sd-field">
            <span>Code</span>
            <input
              value={draft.code}
              maxLength={40}
              required
              autoCapitalize="characters"
              placeholder="SPRING10"
              onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
            />
          </label>
          <div className="pc-sd-field-pair">
            <div className="pc-sd-field">
              <span id="sd-discount-type">Discount type</span>
              <StallSelect
                labelledBy="sd-discount-type"
                value={draft.type}
                onChange={(v) => setDraft({ ...draft, type: v as Draft["type"] })}
                options={[
                  { value: "percentage", label: "Percentage off" },
                  { value: "fixed", label: `Fixed amount off (${symbol})` },
                ]}
              />
            </div>
            <label className="pc-sd-field">
              <span>{draft.type === "percentage" ? "Percent off" : `Amount off (${symbol})`}</span>
              <input
                inputMode="decimal"
                value={draft.value}
                required
                onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              />
            </label>
          </div>
          <div className="pc-sd-field-pair">
            <label className="pc-sd-field">
              <span>Minimum spend ({symbol}), optional</span>
              <input inputMode="decimal" value={draft.minSpend} onChange={(e) => setDraft({ ...draft, minSpend: e.target.value })} />
            </label>
            <label className="pc-sd-field">
              <span>Usage limit, optional</span>
              <input inputMode="numeric" value={draft.maxUses} onChange={(e) => setDraft({ ...draft, maxUses: e.target.value.replace(/\D/g, "") })} />
            </label>
          </div>
          <div className="pc-sd-field">
            <span id="sd-discount-expires">Expires, optional</span>
            <StallDateTime
              labelledBy="sd-discount-expires"
              optional
              placeholder="No expiry"
              value={draft.expires}
              onChange={(v) => setDraft({ ...draft, expires: v })}
            />
          </div>
          <label className="pc-sd-field">
            <span>Note for yourself, optional</span>
            <input value={draft.description} maxLength={160} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </label>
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
              {busy ? "Saving..." : "Save code"}
            </button>
          </div>
        </form>
      </StallSheet>

      <StallConfirm
        open={deleting !== null}
        title="Delete this discount code?"
        body={`${deleting?.code ?? "This code"} will stop working at once. Orders already placed keep their discount.`}
        confirmLabel="Delete code"
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          void call(`/api/dashboard/stores/${stall.id}/stall-discounts/${deleting.id}`, { method: "DELETE" }, "Discount code deleted.").then(
            () => setDeleting(null)
          );
        }}
      />
    </>
  );
}
