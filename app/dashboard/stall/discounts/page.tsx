"use client";

import { useState } from "react";
import { StallLoadState, StallMessage } from "@/components/stalls/StallDashboardShell";
import { StallProLock } from "@/components/stalls/StallProLock";
import { StallConfirm, StallSheet } from "@/components/stalls/StallSheet";
import { StallSelect } from "@/components/stalls/StallSelect";
import { StallDateTime } from "@/components/stalls/StallDateTime";
import { PromoHead, PromoMenu, PromoTag, promoDate } from "@/components/stalls/StallPromoUi";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { currencySymbol, type StallCurrency } from "@/lib/stalls/currencies";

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

  const minSpend = (d: Discount) =>
    d.min_order_amount !== null && Number(d.min_order_amount) > 0 ? `${symbol}${Number(d.min_order_amount).toFixed(2)}` : null;
  const expiry = (d: Discount) => (d.expires_at ? promoDate(d.expires_at) : "No expiry");
  const uses = (d: Discount) => (d.max_uses !== null ? `${d.uses_count} of ${d.max_uses}` : String(d.uses_count));
  const usageBar = (d: Discount) =>
    d.max_uses ? (
      <span className="pc-owner-use-bar" aria-hidden="true">
        <i style={{ width: `${Math.min(100, (d.uses_count / d.max_uses) * 100)}%` }} />
      </span>
    ) : null;
  const menu = (d: Discount) => (
    <PromoMenu
      name={d.code}
      active={d.is_active}
      busy={busy}
      onEdit={() => open(d)}
      onToggle={() => void toggle(d)}
      onDelete={() => setDeleting(d)}
    />
  );

  return (
    <>
      <PromoHead title="Discount codes" action={data?.allowed ? "Add code" : undefined} onAction={() => open("new")} />
      <StallMessage message={message} />
      {!data ? (
        <StallLoadState error={error} onRetry={reload} />
      ) : !data.allowed ? (
        <StallProLock
          title="Discount codes come with Pro"
          body="Give buyers a code at the cart, with an expiry date, a usage limit and a minimum spend. Codes you made before stay saved and switch back on when you upgrade."
        />
      ) : data.discounts.length === 0 ? (
        <section className="pc-owner-card pc-owner-promo-empty">
          <h2>No discount codes yet</h2>
          <p>
            Add a code and share it with your buyers. They type it in at the cart, and the discount comes off the
            item total. Codes cannot be used on an item bought through an accepted offer.
          </p>
        </section>
      ) : (
        <>
          <section className="pc-owner-card pc-owner-table-card pc-owner-promo-card">
            <table className="pc-owner-table pc-owner-promo-table">
              <thead>
                <tr>
                  <th className="c-name">Code</th>
                  <th>Discount</th>
                  <th>Min spend</th>
                  <th>Uses</th>
                  <th>Expires</th>
                  <th>Status</th>
                  <th className="c-more">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.discounts.map((d) => {
                  const status = statusOf(d);
                  return (
                    <tr key={d.id}>
                      <td className="c-name">{d.code}</td>
                      <td>{valueLabel(d, symbol)}</td>
                      <td>{minSpend(d) ?? "None"}</td>
                      <td>
                        {uses(d)}
                        {usageBar(d)}
                      </td>
                      <td>{expiry(d)}</td>
                      <td>
                        <PromoTag live={status.tone === "ok"}>{status.label}</PromoTag>
                      </td>
                      <td className="c-more">{menu(d)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
          <ul className="pc-owner-pcards">
            {data.discounts.map((d) => {
              const status = statusOf(d);
              return (
                <li key={d.id}>
                  <div className="pc-owner-pcard-top">
                    <strong>{d.code}</strong>
                    <PromoTag live={status.tone === "ok"}>{status.label}</PromoTag>
                    {menu(d)}
                  </div>
                  <p className="pc-owner-pcard-deal">
                    {valueLabel(d, symbol)}
                    {minSpend(d) ? ` · ${minSpend(d)} minimum spend` : ""}
                  </p>
                  <p className="pc-owner-pcard-uses">
                    {uses(d)} uses
                    {usageBar(d)}
                  </p>
                  <p>{expiry(d)}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <StallSheet
        variant="panel"
        open={editing !== null}
        title={editing === "new" ? "Add a discount code" : "Edit discount code"}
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
            Code
            <input
              className="pc-owner-input"
              value={draft.code}
              maxLength={40}
              required
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="SPRING10"
              onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
            />
          </label>
          <div className="pc-owner-flabel">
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
          <label className="pc-owner-flabel">
            {draft.type === "percentage" ? "Percent off" : `Amount off (${symbol})`}
            <input
              className="pc-owner-input"
              inputMode="decimal"
              autoComplete="off"
              value={draft.value}
              required
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
            />
          </label>
          <label className="pc-owner-flabel">
            Minimum spend ({symbol}), optional
            <input
              className="pc-owner-input"
              inputMode="decimal"
              autoComplete="off"
              value={draft.minSpend}
              onChange={(e) => setDraft({ ...draft, minSpend: e.target.value })}
            />
          </label>
          <label className="pc-owner-flabel">
            Usage limit, optional
            <input
              className="pc-owner-input"
              inputMode="numeric"
              autoComplete="off"
              value={draft.maxUses}
              onChange={(e) => setDraft({ ...draft, maxUses: e.target.value.replace(/\D/g, "") })}
            />
          </label>
          <div className="pc-owner-flabel">
            <span id="sd-discount-expires">Expires, optional</span>
            <StallDateTime
              compact
              labelledBy="sd-discount-expires"
              optional
              defaultTime="23:59"
              placeholder="No expiry"
              value={draft.expires}
              onChange={(v) => setDraft({ ...draft, expires: v })}
            />
          </div>
          <label className="pc-owner-flabel">
            Note for yourself, optional
            <input
              className="pc-owner-input"
              autoComplete="off"
              value={draft.description}
              maxLength={160}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
          </label>
          {formError ? (
            <p className="pc-owner-error" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="pc-owner-panel-actions">
            <button type="submit" className="pc-owner-btn is-primary" disabled={busy}>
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
