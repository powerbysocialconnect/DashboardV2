"use client";

import { useCallback, useEffect, useState } from "react";
import { dayTime, IssueFailure, issueCall, money, type IssueRequest, type Quotes } from "./api";
import { IssueDialog, Lines, Photos, RequestFacts, StatusPill, Timeline } from "./IssueUi";

type Role = "seller" | "admin";

const ADMIN_FILTERS: Array<[string, string]> = [
  ["escalated", "Needs a decision"],
  ["requested", "Waiting for seller"],
  ["under_review", "Waiting for buyer"],
  ["approved", "Approved"],
  ["refunded", "Refunded"],
  ["rejected", "Declined"],
  ["cancelled", "Withdrawn"],
];

/**
 * The list of refund requests and the box to deal with one. `base` is the route root:
 * `/api/dashboard/stores/[id]/issues` for a stall or store owner and team, `/api/admin/issues` for staff.
 */
export function IssueInbox({ role, base, noun = "order" }: { role: Role; base: string; noun?: string }) {
  const [rows, setRows] = useState<IssueRequest[]>([]);
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState(role === "admin" ? "escalated" : "open");
  const [kind, setKind] = useState<"all" | "stall" | "store">("all");
  const [canDecide, setCanDecide] = useState(role === "admin");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const query = useCallback(
    (p: number) => (role === "admin" ? `${base}?status=${filter}&page=${p}` : `${base}?open=${filter === "open" ? 1 : 0}&page=${p}`),
    [base, filter, role]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const json = await issueCall<{ requests: IssueRequest[]; more: boolean; canDecide?: boolean }>(query(0));
      setRows(json.requests);
      setMore(json.more);
      setPage(0);
      if (role === "seller") setCanDecide(Boolean(json.canDecide));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load requests.");
    } finally {
      setLoading(false);
    }
  }, [query, role]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadMore() {
    try {
      const json = await issueCall<{ requests: IssueRequest[]; more: boolean }>(query(page + 1));
      setRows((r) => [...r, ...json.requests]);
      setMore(json.more);
      setPage(page + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load more.");
    }
  }

  const shown = rows.filter((r) => kind === "all" || (kind === "stall") === r.isStall);
  const filters: Array<[string, string]> = role === "admin" ? ADMIN_FILTERS : [["open", "Needs action"], ["all", "All requests"]];

  return (
    <div className="pc-is">
      <div className="pc-is-pills" role="group" aria-label="Show requests">
        {filters.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>
      {role === "admin" ? (
        <div className="pc-is-pills" role="group" aria-label="Stalls or stores">
          {([["all", "Stalls and stores"], ["stall", "Stalls"], ["store", "Stores"]] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)}>
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {error ? <p className="pc-is-error" role="alert">{error}</p> : null}

      {loading ? (
        <p className="pc-is-mute" role="status">Loading requests...</p>
      ) : shown.length === 0 ? (
        <div className="pc-is-empty">
          <strong>{filter === "open" || filter === "escalated" ? "Nothing needs you right now" : "No requests here"}</strong>
          {role === "seller"
            ? `When a buyer reports a problem with an ${noun}, it appears here with their photos and what they are asking for.`
            : "Requests that match this view will appear here."}
        </div>
      ) : (
        <div className="pc-is-list">
          {shown.map((r) => (
            <button key={r.id} type="button" className="pc-is-row" onClick={() => setOpenId(r.id)}>
              <span style={{ minWidth: 0 }}>
                <strong>{r.reasonLabel}</strong>
                <span className="pc-is-mute">
                  {role === "admin" ? (r.isStall ? "Stall" : "Store") + " · " : ""}Order {r.orderId.slice(0, 8).toUpperCase()} · {money(r.requestedMinor, r.currency)} asked · {dayTime(r.createdAt)}
                </span>
              </span>
              <StatusPill request={r} viewer={role} />
            </button>
          ))}
        </div>
      )}
      {more ? <button type="button" className="pc-is-btn is-small" onClick={() => void loadMore()}>Show more</button> : null}

      <IssueDetail role={role} base={base} id={openId} canDecideHint={canDecide} onClose={() => setOpenId(null)} onChanged={load} />
    </div>
  );
}

type Mode = null | "reply" | "approve" | "reject" | "advise";
type Pick = "requested" | "full" | "custom";

function IssueDetail({ role, base, id, canDecideHint, onClose, onChanged }: { role: Role; base: string; id: string | null; canDecideHint: boolean; onClose: () => void; onChanged: () => Promise<void> }) {
  const [request, setRequest] = useState<IssueRequest | null>(null);
  const [quotes, setQuotes] = useState<Quotes | null>(null);
  const [canDecide, setCanDecide] = useState(canDecideHint);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [mode, setMode] = useState<Mode>(null);
  const [note, setNote] = useState("");
  const [audience, setAudience] = useState<"all" | "seller" | "admin">("all");
  const [pick, setPick] = useState<Pick>("requested");
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const json = await issueCall<{ request: IssueRequest; quotes: Quotes | null; canDecide?: boolean }>(`${base}/${id}`);
      setRequest(json.request);
      setQuotes(json.quotes);
      if (role === "seller") setCanDecide(Boolean(json.canDecide));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this request.");
    }
  }, [base, id, role]);

  useEffect(() => {
    setRequest(null); setQuotes(null); setError(""); setOk(""); setMode(null); setNote(""); setAudience("all"); setPick("requested"); setCustom("");
    if (id) void load();
  }, [id, load]);

  if (!id) return <IssueDialog open={false} title="" onClose={onClose}>{null}</IssueDialog>;

  const r = request;
  const cur = r?.currency ?? "GBP";
  const maxMinor = quotes?.full.refundMinor ?? 0;
  const sameAsFull = quotes ? quotes.requested.refundMinor === quotes.full.refundMinor : false;
  const customMinor = Math.round(Number(custom.replace(/,/g, ".")) * 100);
  const customOk = Number.isFinite(customMinor) && customMinor >= 1 && customMinor <= maxMinor;
  const chosen = !quotes ? null : pick === "custom" ? (customOk ? { refundMinor: customMinor, deductionMinor: null as number | null } : null) : pick === "full" || sameAsFull ? quotes.full : quotes.requested;
  const gapMinor = chosen && chosen.deductionMinor !== null ? Math.max(0, chosen.refundMinor - chosen.deductionMinor) : 0;
  const fullPick = !!quotes && (pick === "full" || sameAsFull ? quotes.full.full : quotes.requested.full);
  const feeMinor = fullPick ? Math.min(gapMinor, quotes?.buyerProtectionMinor ?? 0) : 0;
  const taxPart = gapMinor - feeMinor;
  const both = feeMinor > 0 && taxPart > 0;
  const gapParts = [feeMinor > 0 ? `the Buyer Protection fee${both ? ` (${money(feeMinor, cur)})` : ""}` : "", taxPart > 0 ? `tax${both ? ` (${money(taxPart, cur)})` : ""}` : ""].filter(Boolean);
  const gapNote = gapMinor > 0 ? ` The other ${money(gapMinor, cur)} is ${gapParts.join(" and ")}, which PixeoCommerce refunds itself, not ${role === "seller" ? "from you" : "from the seller"}.` : "";
  const refundBody = pick === "custom" ? { amountMinor: customMinor } : pick === "full" || sameAsFull ? "full" : "requested";

  async function send(action: "reply" | "approve" | "reject" | "advise") {
    if (!r) return;
    setBusy(true);
    setError("");
    setOk("");
    try {
      const body: Record<string, unknown> = { action, note: note.trim() };
      if (action === "reply" || action === "advise") body.audience = role === "admin" ? (action === "advise" ? "all" : audience) : audience === "seller" ? "seller" : "all";
      if (action === "approve") {
        body.refund = refundBody;
        body.expectedMinor = chosen?.refundMinor;
      }
      const res = await issueCall<{ state?: string; message?: string }>(`${base}/${r.id}`, { body });
      setOk(
        action === "approve"
          ? res.message || (res.state === "refunded" ? "Refund sent to the buyer." : "Refund approved. It is being sent to the buyer.")
          : action === "reject"
            ? "Request declined. The buyer has been told."
            : action === "advise"
              ? "Sent to the buyer and the seller."
              : "Message sent."
      );
      setMode(null);
      setNote("");
      await Promise.all([load(), onChanged()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      if (e instanceof IssueFailure && (e.status === 409 || e.status === 502 || e.status === 503)) await Promise.all([load(), onChanged()]);
    } finally {
      setBusy(false);
    }
  }

  const storeDecides = Boolean(r && !r.isStall);
  const needNote = mode === "reject" || mode === "advise" || mode === "reply";

  return (
    <IssueDialog open title={r ? r.reasonLabel : "Request"} onClose={onClose}>
      {!r ? (
        error ? <p className="pc-is-error" role="alert">{error}</p> : <p className="pc-is-mute" role="status">Loading...</p>
      ) : (
        <>
          <div className="pc-is-card-head">
            <span className="pc-is-mute">Order {r.orderId.slice(0, 8).toUpperCase()}{role === "admin" ? ` · ${r.isStall ? "Stall" : "Store"}` : ""}</span>
            <StatusPill request={r} viewer={role} />
          </div>

          {r.fundsNotRecovered ? <p className="pc-is-error" role="alert">Seller funds not recovered. The refund went out but the seller's payout could not cover it. Staff will follow up.</p> : null}
          {r.refundError && !r.fundsNotRecovered && (r.status === "approved" || r.status === "escalated") ? (
            <p className="pc-is-error" role="alert">The last refund try did not go through: {r.refundError}</p>
          ) : null}
          {r.status === "requested" && r.isStall ? <p className="pc-is-note">{role === "seller" ? `Reply by ${dayTime(r.respondBy)}.` : `The seller has until ${dayTime(r.respondBy)} to reply.`} If no one replies, it passes to PixeoCommerce.</p> : null}
          {r.status === "rejected" && r.escalateUntil && !r.final ? <p className="pc-is-note">The buyer can ask PixeoCommerce to look again until {dayTime(r.escalateUntil)}.</p> : null}

          <RequestFacts request={r} viewer={role} />
          <div className="pc-is-field">
            <span>What the buyer said</span>
            <p className="pc-is-quote" style={{ fontWeight: 400 }}>{r.description}</p>
          </div>
          <Lines request={r} />
          <Photos request={r} />
          <Timeline events={r.events} viewer={role} />

          {ok ? <p className="pc-is-ok" role="status">{ok}</p> : null}
          {error ? <p className="pc-is-error" role="alert">{error}</p> : null}

          {mode === null ? (
            <>
              {role === "seller" && !canDecide && (r.can.approve || r.can.reject) ? <p className="pc-is-note">Only the owner can approve or decline a refund. You can reply to the buyer.</p> : null}
              {role === "admin" && storeDecides && r.can.advise ? <p className="pc-is-note">Only the store owner can decide this one. You can write to both sides.</p> : null}
              <div className="pc-is-actions">
                {r.can.reply && (role === "seller" || !storeDecides || !r.can.advise) ? (
                  <button type="button" className="pc-is-btn" onClick={() => setMode("reply")}>{role === "seller" ? "Reply or ask for details" : "Write a message"}</button>
                ) : null}
                {r.can.advise ? <button type="button" className="pc-is-btn is-primary" onClick={() => setMode("advise")}>Advise both sides</button> : null}
                {r.can.approve && (role === "admin" || canDecide) && quotes ? <button type="button" className="pc-is-btn is-primary" onClick={() => setMode("approve")}>Approve refund</button> : null}
                {r.can.reject && (role === "admin" || canDecide) ? <button type="button" className="pc-is-btn is-danger" onClick={() => setMode("reject")}>Decline</button> : null}
              </div>
            </>
          ) : (
            <div className="pc-is-card" style={{ background: "var(--is-soft)" }}>
              {mode === "approve" && quotes ? (
                <fieldset className="pc-is-choices">
                  <legend>How much to refund</legend>
                  <label className="pc-is-choice">
                    <input type="radio" name="amount" checked={pick === "requested" || (sameAsFull && pick === "full")} onChange={() => setPick("requested")} />
                    <span><b>{sameAsFull ? "Full refund" : "What the buyer asked for"}</b><small>{quotes.requested.full ? "Everything left on this order" : "The items they chose"}</small></span>
                    <em>{money(quotes.requested.refundMinor, cur)}</em>
                  </label>
                  {!sameAsFull ? (
                    <label className="pc-is-choice">
                      <input type="radio" name="amount" checked={pick === "full"} onChange={() => setPick("full")} />
                      <span><b>Full refund</b><small>Everything left on this order</small></span>
                      <em>{money(quotes.full.refundMinor, cur)}</em>
                    </label>
                  ) : null}
                  <label className="pc-is-choice">
                    <input type="radio" name="amount" checked={pick === "custom"} onChange={() => setPick("custom")} />
                    <span><b>Another amount</b><small>Up to {money(maxMinor, cur)}</small></span>
                  </label>
                  {pick === "custom" ? (
                    <label className="pc-is-field">
                      <span>Amount ({cur})</span>
                      <input inputMode="decimal" value={custom} className={custom && !customOk ? "is-invalid" : ""} onChange={(e) => setCustom(e.target.value)} placeholder="0.00" />
                      {custom && !customOk ? <span className="pc-is-error" role="alert">Enter an amount from 0.01 to {(maxMinor / 100).toFixed(2)}.</span> : null}
                    </label>
                  ) : null}
                  {chosen && r.isStall && chosen.deductionMinor !== null ? (
                    <p className="pc-is-mute">
                      {role === "seller" ? "Taken from your payout" : "Taken from the seller's payout"}: {money(chosen.deductionMinor, cur)}. The buyer gets {money(chosen.refundMinor, cur)}.{gapNote}
                    </p>
                  ) : null}
                  {!r.isStall ? <p className="pc-is-mute">This refund is paid from your own Stripe account.</p> : null}
                </fieldset>
              ) : null}
              {mode === "reject" ? (
                <p className="pc-is-note">
                  {r.isStall ? "The buyer has 48 hours to ask PixeoCommerce to look again." : "The buyer can ask us to review a declined request for 7 days."} Tell them why.
                </p>
              ) : null}
              {mode === "reply" && role === "admin" ? (
                <div className="pc-is-pills" role="group" aria-label="Who reads this">
                  {([["all", "Buyer and seller"], ["seller", "Seller only"], ["admin", "Staff note"]] as const).map(([key, label]) => (
                    <button key={key} type="button" aria-pressed={audience === key} onClick={() => setAudience(key)}>{label}</button>
                  ))}
                </div>
              ) : null}
              {mode === "reply" && role === "seller" ? (
                <div className="pc-is-pills" role="group" aria-label="Who reads this">
                  {([["all", "Tell the buyer"], ["seller", "Note for my team"]] as const).map(([key, label]) => (
                    <button key={key} type="button" aria-pressed={audience === key} onClick={() => setAudience(key)}>{label}</button>
                  ))}
                </div>
              ) : null}
              <label className="pc-is-field">
                <span>
                  {mode === "approve" ? "Message to the buyer (optional)" : mode === "reject" ? "Why are you declining?" : mode === "advise" ? "Advice for the buyer and the store" : mode === "reply" && role === "seller" && audience === "all" ? "Reply or ask for more details" : "Message"}
                </span>
                <textarea rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <div className="pc-is-actions">
                <button
                  type="button"
                  className={`pc-is-btn is-small ${mode === "reject" ? "is-danger is-solid" : "is-primary"}`}
                  disabled={busy || (needNote && !note.trim()) || (mode === "approve" && !chosen)}
                  onClick={() => void send(mode)}
                >
                  {busy
                    ? "Working..."
                    : mode === "approve"
                      ? `Approve ${chosen ? money(chosen.refundMinor, cur) : "refund"}`
                      : mode === "reject"
                        ? "Decline request"
                        : mode === "advise"
                          ? "Send advice"
                          : "Send"}
                </button>
                <button type="button" className="pc-is-btn is-small" disabled={busy} onClick={() => { setMode(null); setError(""); }}>Not now</button>
              </div>
            </div>
          )}
        </>
      )}
    </IssueDialog>
  );
}
