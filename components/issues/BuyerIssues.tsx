"use client";

import { useCallback, useEffect, useState } from "react";
import { dayOnly, dayTime, IssueFailure, issueCall, money, type IssueRequest } from "./api";
import { IssueDialog, Lines, Photos, PhotoPicker, RequestFacts, StatusPill, Timeline, uploadPicked, type Picked } from "./IssueUi";

interface Overview {
  requests: IssueRequest[];
  canRequest: boolean;
  reasons: Array<{ code: string; label: string; until: string | null }>;
  currency: string;
  wholeOrderMinor: number;
  items: Array<{ index: number; name: string; quantity: number; refundMinor: number }>;
  maxPhotos: number;
  photosKeptDays: number;
}

export type SellerKind = "store" | "business" | "private";

function closedCopy(kind: SellerKind) {
  if (kind === "business") {
    return "For faulty or not-as-described items bought from a business seller, your statutory rights still apply (including the 30-day right to reject in the UK and at least a 2-year legal guarantee in the EU). Contact support if your window has closed.";
  }
  if (kind === "private") return "Private sales don't include a 14-day change-of-mind return right, unless the seller offers one. Items must still match the listing.";
  return "The time to report a problem with this order has passed. You can still contact the store directly.";
}

/**
 * Problems and refund requests for one order: the buyer's form, what has happened so far, and the
 * buttons the server says are allowed. `noHold`: this stall is paid straight away, so nothing is held or paused. `token` is the private order link for buyers who are not signed in.
 */
export function BuyerIssues({ orderId, token, kind, noHold, onChanged }: { orderId: string; token?: string; kind: SellerKind; noHold?: boolean; onChanged?: () => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const url = `/api/buying/orders/${encodeURIComponent(orderId)}/issues`;

  const load = useCallback(async () => {
    try {
      setData(await issueCall<Overview>(url, { token }));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load requests.");
    }
  }, [url, token]);

  useEffect(() => {
    void load();
  }, [load]);

  // "Report a problem" and "View problem" link here. This part fills in after the page does, so the
  // browser's own jump lands too high.
  const ready = Boolean(data);
  useEffect(() => {
    if (ready && window.location.hash === "#issues") {
      document.getElementById("issues")?.scrollIntoView({ block: "start" });
    }
  }, [ready]);

  const changed = useCallback(async () => {
    await load();
    onChanged?.();
  }, [load, onChanged]);

  if (!data) {
    return (
      <section className="pc-is pc-is-card" id="problem" aria-busy={!error}>
        <h2>Problems with this order</h2>
        {error ? <p className="pc-is-error" role="alert">{error}</p> : <p className="pc-is-mute" role="status">Loading...</p>}
      </section>
    );
  }

  const open = data.requests.some((r) => ["requested", "under_review", "escalated"].includes(r.status));

  return (
    <section className="pc-is pc-is-card" id="problem">
      <div className="pc-is-head">
        <h2>Problems with this order</h2>
        {data.canRequest ? (
          <button type="button" className="pc-is-btn is-primary is-small" onClick={() => { setNotice(""); setFormOpen(true); }}>
            {data.requests.length ? "Report another problem" : "Report a problem"}
          </button>
        ) : null}
      </div>
      {error ? <p className="pc-is-error" role="alert">{error}</p> : null}
      {notice ? <p className="pc-is-ok" role="status">{notice}</p> : null}

      {data.requests.length === 0 ? (
        data.canRequest ? (
          <p className="pc-is-mute">
            {kind === "store"
              ? "If something is wrong with this order, tell us what happened and we'll review it."
              : `If something is wrong with this order, tell the seller what happened. They can reply, refund you or ask for more information.${noHold ? "" : " While payment is still held, opening a request pauses it until the issue is resolved."}`}
          </p>
        ) : (
          <p className="pc-is-note">{closedCopy(kind)}</p>
        )
      ) : (
        data.requests.map((r) => <RequestCard key={r.id} request={r} kind={kind} maxPhotos={data.maxPhotos} keptDays={data.photosKeptDays} token={token} onChanged={changed} setNotice={setNotice} />)
      )}
      {!data.canRequest && data.requests.length > 0 && !open ? <p className="pc-is-mute">{closedCopy(kind)}</p> : null}

      <RequestForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        overview={data}
        orderId={orderId}
        token={token}
        kind={kind}
        onSent={async (message) => {
          setNotice(message);
          await changed();
        }}
      />
    </section>
  );
}

function RequestCard({ request: r, kind, maxPhotos, keptDays, token, onChanged, setNotice }: { request: IssueRequest; kind: SellerKind; maxPhotos: number; keptDays: number; token?: string; onChanged: () => Promise<void>; setNotice: (s: string) => void }) {
  const [mode, setMode] = useState<null | "reply" | "photos" | "escalate" | "cancel">(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const room = Math.max(0, maxPhotos - r.photos.length);

  async function act(action: "reply" | "escalate" | "cancel") {
    setBusy(true);
    setError("");
    try {
      await issueCall(`/api/buying/issues/${r.id}`, { body: { action, message: text.trim() }, token });
      setText("");
      setMode(null);
      setNotice(action === "reply" ? "Message sent." : action === "escalate" ? (kind === "store" ? "Sent. We'll review this." : "Sent to PixeoCommerce.") : "Request withdrawn.");
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      if (e instanceof IssueFailure && e.status === 409) await onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function sendPhotos() {
    setBusy(true);
    setError("");
    const failed = await uploadPicked(r.id, picked, setPicked, token);
    setBusy(false);
    if (failed) {
      setError(`${failed} photo${failed > 1 ? "s" : ""} did not upload. Remove or try again.`);
      return;
    }
    setPicked([]);
    setMode(null);
    setNotice("Photos added.");
    await onChanged();
  }

  const waiting = r.status === "requested";
  const needInfo = r.status === "under_review";
  const declinedCanEscalate = r.status === "rejected" && !r.final && r.escalateUntil;

  return (
    <article className="pc-is-card" aria-label={`Request: ${r.reasonLabel}`}>
      <div className="pc-is-card-head">
        <div>
          <strong>{r.reasonLabel}</strong>
          <span className="pc-is-mute">Request {r.id.slice(0, 8).toUpperCase()}</span>
        </div>
        <StatusPill request={r} viewer="buyer" />
      </div>

      {needInfo ? <p className="pc-is-note">The seller needs more information. Reply below to keep your request moving.</p> : null}
      {waiting && r.isStall ? <p className="pc-is-mute">The seller has until {dayTime(r.respondBy)} to reply. After that you can ask PixeoCommerce to step in.</p> : null}
      {waiting && !r.isStall ? <p className="pc-is-mute">We'll review this. You will get an email when there is an update.</p> : null}
      {r.status === "escalated" ? <p className="pc-is-note">{r.isStall ? "PixeoCommerce is looking at this now. You will get an email with the decision." : "We'll review this and get back to you by email."}</p> : null}
      {r.status === "rejected" ? (
        <p className="pc-is-note">
          {r.final ? "This decision is final." : declinedCanEscalate ? `You can ask PixeoCommerce to look again until ${dayTime(r.escalateUntil!)}.` : "This request was declined."}
        </p>
      ) : null}
      {r.status === "approved" || r.status === "refunded" ? (
        <p className="pc-is-ok">
          {r.status === "refunded" ? "Refunded" : "Approved"}: {money(r.refundMinor ?? r.requestedMinor, r.currency)}
          {r.refundMinor !== null && r.refundMinor < r.requestedMinor ? ` (part of the ${money(r.requestedMinor, r.currency)} you asked for)` : ""}.
          {r.status === "approved" ? " It is on its way back to the way you paid." : ""}
        </p>
      ) : null}

      <RequestFacts request={r} viewer="buyer" />
      <div className="pc-is-field">
        <span>What you told us</span>
        <p className="pc-is-quote" style={{ fontWeight: 400 }}>{r.description}</p>
      </div>
      <Lines request={r} />
      <Photos request={r} />
      {r.photos.length > 0 && !r.photosDeletedAt ? <p className="pc-is-mute">Photos are kept for {keptDays} days after the request closes.</p> : null}
      <Timeline events={r.events} viewer="buyer" />

      {error ? <p className="pc-is-error" role="alert">{error}</p> : null}

      {mode === "reply" || mode === "escalate" || mode === "cancel" ? (
        <div className="pc-is-card" style={{ background: "var(--is-soft)" }}>
          {mode === "cancel" ? (
            <p>Withdraw this request? The seller will be told. You cannot undo this.</p>
          ) : (
            <label className="pc-is-field">
              <span>{mode === "escalate" ? "Anything to add for PixeoCommerce? (optional)" : "Your message"}</span>
              <textarea rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
          )}
          <div className="pc-is-actions">
            <button type="button" className={`pc-is-btn is-small ${mode === "cancel" ? "is-danger is-solid" : "is-primary"}`} disabled={busy || (mode === "reply" && !text.trim())} onClick={() => void act(mode)}>
              {busy ? "Sending..." : mode === "reply" ? "Send message" : mode === "escalate" ? "Ask PixeoCommerce to look" : "Withdraw request"}
            </button>
            <button type="button" className="pc-is-btn is-small" disabled={busy} onClick={() => { setMode(null); setError(""); }}>
              Not now
            </button>
          </div>
        </div>
      ) : mode === "photos" ? (
        <div className="pc-is-card" style={{ background: "var(--is-soft)" }}>
          <PhotoPicker picked={picked} setPicked={setPicked} max={room} disabled={busy} />
          <div className="pc-is-actions">
            <button type="button" className="pc-is-btn is-small is-primary" disabled={busy || !picked.some((p) => p.state === "ready" || p.state === "failed")} onClick={() => void sendPhotos()}>
              {busy ? "Uploading..." : "Upload photos"}
            </button>
            <button type="button" className="pc-is-btn is-small" disabled={busy} onClick={() => { setMode(null); setPicked([]); setError(""); }}>
              Not now
            </button>
          </div>
        </div>
      ) : (
        <div className="pc-is-actions">
          {r.can.reply ? <button type="button" className={`pc-is-btn is-small${needInfo ? " is-primary" : ""}`} onClick={() => setMode("reply")}>{needInfo ? "Reply with the details" : "Send a message"}</button> : null}
          {r.can.addPhotos && room > 0 ? <button type="button" className="pc-is-btn is-small" onClick={() => setMode("photos")}>Add photos</button> : null}
          {r.can.escalate ? <button type="button" className="pc-is-btn is-small" onClick={() => setMode("escalate")}>{kind === "store" ? "Ask us to review" : "Ask PixeoCommerce to look"}</button> : null}
          {r.can.cancel ? <button type="button" className="pc-is-btn is-small is-danger" onClick={() => setMode("cancel")}>Withdraw request</button> : null}
        </div>
      )}
      <span hidden>{dayOnly(r.createdAt)}</span>
    </article>
  );
}

function RequestForm({ open, onClose, overview, orderId, token, kind, onSent }: { open: boolean; onClose: () => void; overview: Overview; orderId: string; token?: string; kind: SellerKind; onSent: (message: string) => Promise<void> }) {
  const { items, reasons, currency } = overview;
  const choosable = items.length > 1 || items.some((i) => i.quantity > 1);
  const [scope, setScope] = useState<"all" | "some">("all");
  const [qty, setQty] = useState<Record<number, number>>({});
  const [reason, setReason] = useState("");
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setScope("all"); setQty({}); setReason(""); setText(""); setPicked([]); setError(""); setTouched(false); setCreatedId(null);
    }
  }, [open]);

  const chosen = items.filter((i) => (qty[i.index] ?? 0) > 0);
  const estimate = scope === "all" ? overview.wholeOrderMinor : chosen.reduce((t, i) => t + Math.round((i.refundMinor * (qty[i.index] ?? 0)) / i.quantity), 0);
  const length = [...text.trim()].length;
  const textBad = length < 10 || length > 2000;
  const invalid = !reason || textBad || (scope === "some" && chosen.length === 0);
  const anyBusy = picked.some((p) => p.state === "preparing");

  async function send() {
    setTouched(true);
    setError("");
    if (createdId) {
      setBusy(true);
      const failed = await uploadPicked(createdId, picked, setPicked, token);
      setBusy(false);
      if (failed) return setError(`${failed} photo${failed > 1 ? "s" : ""} still did not upload. Remove them or try again. Your request is already sent.`);
      await onSent("Request sent with your photos.");
      return onClose();
    }
    if (invalid) return;
    setBusy(true);
    try {
      const sentItems = scope === "all" ? null : chosen.map((i) => ({ index: i.index, quantity: qty[i.index] }));
      const made = await issueCall<{ id: string }>(`/api/buying/orders/${encodeURIComponent(orderId)}/issues`, { body: { reason, description: text.trim(), items: sentItems }, token });
      setCreatedId(made.id);
      const failed = await uploadPicked(made.id, picked, setPicked, token);
      if (failed) {
        setError(`Your request is sent, but ${failed} photo${failed > 1 ? "s" : ""} did not upload. Try again, or close this and add them later.`);
        await onSent("Request sent. Some photos did not upload.");
      } else {
        await onSent(kind === "store" ? "Request sent. We'll review this." : "Request sent. The seller will see it and reply.");
        onClose();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <IssueDialog open={open} title="Report a problem" onClose={() => (busy ? undefined : onClose())}>
      {createdId && !error ? <p className="pc-is-ok" role="status">Your request is sent.</p> : null}
      {!createdId ? (
        <>
          {choosable ? (
            <fieldset className="pc-is-choices">
              <legend>What is the problem with?</legend>
              <label className="pc-is-choice">
                <input type="radio" name="scope" checked={scope === "all"} onChange={() => setScope("all")} />
                <span><b>The whole order</b><small>Up to {money(overview.wholeOrderMinor, currency)}</small></span>
              </label>
              <label className="pc-is-choice">
                <input type="radio" name="scope" checked={scope === "some"} onChange={() => setScope("some")} />
                <span><b>Only some items</b><small>Choose which ones below</small></span>
              </label>
            </fieldset>
          ) : null}
          {scope === "some" ? (
            <fieldset className="pc-is-choices">
              <legend>Which items?</legend>
              {items.map((i) => {
                const n = qty[i.index] ?? 0;
                return (
                  <div key={i.index} className="pc-is-choice" style={{ alignItems: "center" }}>
                    <input type="checkbox" aria-label={i.name} checked={n > 0} onChange={(e) => setQty({ ...qty, [i.index]: e.target.checked ? i.quantity : 0 })} />
                    <span><b>{i.name}</b><small>{money(i.refundMinor, currency)}{i.quantity > 1 ? ` for ${i.quantity}` : ""}</small></span>
                    {i.quantity > 1 && n > 0 ? (
                      <span className="pc-is-qty" style={{ flex: "none", display: "inline-flex" }}>
                        <button type="button" aria-label="Fewer" disabled={n <= 1} onClick={() => setQty({ ...qty, [i.index]: n - 1 })}>-</button>
                        <span>{n}</span>
                        <button type="button" aria-label="More" disabled={n >= i.quantity} onClick={() => setQty({ ...qty, [i.index]: n + 1 })}>+</button>
                      </span>
                    ) : null}
                  </div>
                );
              })}
              {touched && chosen.length === 0 ? <p className="pc-is-error" role="alert">Choose at least one item.</p> : null}
            </fieldset>
          ) : null}

          <fieldset className="pc-is-choices">
            <legend>What went wrong?</legend>
            {reasons.map((r) => (
              <label key={r.code} className="pc-is-choice">
                <input type="radio" name="reason" checked={reason === r.code} onChange={() => setReason(r.code)} />
                <span><b>{r.label}</b>{r.until ? <small>Until {dayOnly(r.until)}</small> : null}</span>
              </label>
            ))}
            {touched && !reason ? <p className="pc-is-error" role="alert">Choose what went wrong.</p> : null}
          </fieldset>

          <label className="pc-is-field">
            <span>Tell us what happened</span>
            <textarea rows={5} value={text} maxLength={2000} className={touched && textBad ? "is-invalid" : ""} aria-invalid={touched && textBad} onChange={(e) => setText(e.target.value)} placeholder="What you ordered, what arrived, and what you would like to happen" />
            <span className="pc-is-count">{length < 10 ? `At least 10 characters (${length})` : `${length} / 2000`}</span>
            {touched && textBad ? <span className="pc-is-error" role="alert">Please write at least 10 characters.</span> : null}
          </label>
        </>
      ) : null}

      <PhotoPicker picked={picked} setPicked={setPicked} max={overview.maxPhotos} disabled={busy} />

      {!createdId ? <p className="pc-is-mute">Refund asked for: <b style={{ color: "var(--is-ink)" }}>{money(estimate, currency)}</b>. The seller or PixeoCommerce decides the final amount.</p> : null}
      {error ? <p className="pc-is-error" role="alert">{error}</p> : null}
      <div className="pc-is-actions">
        <button type="button" className="pc-is-btn is-primary" disabled={busy || anyBusy} onClick={() => void send()}>
          {busy ? (picked.some((p) => p.state === "uploading") ? "Uploading photos..." : "Sending...") : createdId ? "Try the photos again" : "Send request"}
        </button>
        <button type="button" className="pc-is-btn" disabled={busy} onClick={onClose}>{createdId ? "Close" : "Cancel"}</button>
      </div>
    </IssueDialog>
  );
}
