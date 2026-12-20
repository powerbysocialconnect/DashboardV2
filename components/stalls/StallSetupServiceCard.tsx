"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Clock, History, ShieldOff, Wrench } from "lucide-react";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import {
  stallSetupPackageLabel,
  type StallOwnerHistoryItem,
  type StallSetupPackage,
  type StallSetupRequestStatus,
} from "@/lib/stalls/setupService";

interface SetupPriceInfo {
  package: StallSetupPackage;
  priceId: string;
  unitAmount: number;
  currency: string;
  formatted: string;
}

interface SetupServicePayload {
  available: boolean;
  price: SetupPriceInfo | null;
  packages?: {
    items: SetupPriceInfo | null;
    styled: SetupPriceInfo | null;
  };
  isOwner: boolean;
  request: {
    id: string;
    status: StallSetupRequestStatus;
    active: boolean;
    package: StallSetupPackage;
    itemsAddedByAdmin: number;
    maxItems: number;
    isFounderOverride?: boolean;
    notes: string | null;
    paidAt: string;
    accessUntil: string;
    daysLeft: number;
    completedAt: string | null;
    closedAt: string | null;
  } | null;
  history: StallOwnerHistoryItem[];
}

function statusLabel(status: StallSetupRequestStatus, active: boolean): string {
  if (status === "paid") return active ? "Paid" : "Expired";
  if (status === "in_progress") return active ? "In progress" : "Expired";
  if (status === "done") return "Done";
  return "Access ended";
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StallSetupServiceCard() {
  const stall = useActiveStall();
  const setup = useStallData<SetupServicePayload>(stall.id, "stall-setup-service");
  const [selectedPackage, setSelectedPackage] = useState<StallSetupPackage>("items");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const bookingRef = useRef(false);
  const [closing, setClosing] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (setup.loading) return null;
  if (setup.error || !setup.data) return null;

  const { available, packages, price, isOwner, request, history } = setup.data;
  const itemsPrice = packages?.items ?? (price?.package === "items" ? price : null);
  const styledPrice = packages?.styled ?? (price?.package === "styled" ? price : null);
  const effectivePackage: StallSetupPackage =
    selectedPackage === "styled" && styledPrice
      ? "styled"
      : itemsPrice
      ? "items"
      : styledPrice
      ? "styled"
      : "items";
  const selectedPrice = effectivePackage === "styled" ? styledPrice : itemsPrice;
  const hasActive = Boolean(request?.active);

  async function handleBook() {
    if (bookingRef.current || !selectedPrice) return;
    bookingRef.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-setup-service`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ package: effectivePackage, notes }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        setMessage({ ok: false, text: json.error || "Could not start checkout. Please try again." });
        bookingRef.current = false;
        setBusy(false);
        return;
      }
      window.location.assign(json.url);
    } catch {
      setMessage({ ok: false, text: "Could not reach checkout. Please try again." });
      bookingRef.current = false;
      setBusy(false);
    }
  }

  async function handleCloseAccess() {
    setClosing(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-setup-service`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: json.error || "Could not end setup access." });
        return;
      }
      setMessage({ ok: true, text: "Team editing access has ended for your stall." });
      await setup.reload();
    } catch {
      setMessage({ ok: false, text: "Could not end setup access. Please try again." });
    } finally {
      setClosing(false);
    }
  }

  return (
    <section className="pc-sd-card" aria-labelledby="stall-setup-service-heading">
      <div className="pc-sd-feature-head">
        <h2 id="stall-setup-service-heading" style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
          <Wrench size={18} aria-hidden="true" />
          <span>Let us set up your stall</span>
        </h2>
        {request ? (
          <span
            className={`pc-sd-badge${request.status === "done" || hasActive ? " is-ok" : ""}`}
            style={{ borderRadius: "6px" }}
          >
            {statusLabel(request.status, hasActive)}
          </span>
        ) : null}
      </div>

      <p className="pc-sd-hint">
        Pick a one-off package and our team sets up your stall for you. Access stays open for 14 days
        (or until you end it early) and every change appears below.
      </p>

      {hasActive && request ? (
        <div
          style={{
            marginTop: "12px",
            padding: "12px",
            borderRadius: "8px",
            border: "1px solid #e5e0da",
            background: "#faf9f7",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: 600 }}>
            <Clock size={15} aria-hidden="true" />
            <span>
              {request.status === "in_progress"
                ? "Our team is working on your stall"
                : "Setup booked, waiting for our team"}
            </span>
          </div>
          <p className="pc-sd-hint" style={{ marginTop: "6px", color: "#141312" }}>
            <strong>Package:</strong> {stallSetupPackageLabel(request.package)} ·{" "}
            {request.itemsAddedByAdmin} of {request.maxItems} items added
          </p>
          <p className="pc-sd-hint" style={{ marginTop: "4px" }}>
            {request.daysLeft === 1 ? "1 day left" : `${request.daysLeft} days left`} of team editing access.
          </p>
          {request.package === "items" && isOwner && !stall.adminEditing ? (
            <p className="pc-sd-hint" style={{ marginTop: "4px" }}>
              Need styling too? End this booking first to book Stall setup and styling.
            </p>
          ) : null}
          {request.notes ? (
            <p className="pc-sd-hint" style={{ marginTop: "6px", color: "#141312" }}>
              <strong>Your notes:</strong> {request.notes}
            </p>
          ) : null}
          {isOwner && !stall.adminEditing ? (
            <div style={{ marginTop: "12px" }}>
              <button
                type="button"
                className="pc-sd-btn"
                style={{ borderRadius: "6px" }}
                disabled={closing}
                onClick={handleCloseAccess}
              >
                <ShieldOff size={15} aria-hidden="true" />
                <span>{closing ? "Ending access..." : "Done, remove access"}</span>
              </button>
            </div>
          ) : null}
        </div>
      ) : request && request.status === "done" ? (
        <div
          style={{
            marginTop: "12px",
            padding: "12px",
            borderRadius: "8px",
            border: "1px solid #d1e7dd",
            background: "#f3faf6",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "14px",
          }}
        >
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>Your stall setup is marked done and team editing access has ended.</span>
        </div>
      ) : null}

      {!hasActive && isOwner && !stall.adminEditing ? (
        <div style={{ marginTop: "12px", display: "grid", gap: "12px" }}>
          {available && (itemsPrice || styledPrice) ? (
            <>
              <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
                <legend
                  style={{
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#141312",
                    marginBottom: "8px",
                  }}
                >
                  Choose a package
                </legend>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "10px",
                  }}
                >
                  {itemsPrice ? (
                    <label
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                        padding: "12px",
                        borderRadius: "8px",
                        border:
                          effectivePackage === "items"
                            ? "2px solid #141312"
                            : "1px solid #d9d2c9",
                        background: effectivePackage === "items" ? "#faf9f7" : "#ffffff",
                        cursor: "pointer",
                      }}
                    >
                      <span
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                        }}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 650, fontSize: "14px", color: "#141312" }}>
                          <input
                            type="radio"
                            name="stall-setup-package"
                            value="items"
                            checked={effectivePackage === "items"}
                            onChange={() => setSelectedPackage("items")}
                            style={{ width: "16px", height: "16px", accentColor: "#141312", margin: 0 }}
                          />
                          <span>Stall setup</span>
                        </span>
                        <span
                          className="pc-sd-badge is-neutral"
                          style={{ borderRadius: "6px", fontSize: "12px" }}
                        >
                          {itemsPrice.formatted}
                        </span>
                      </span>
                      <span style={{ fontSize: "13px", color: "#595650", lineHeight: 1.4 }}>
                        Up to 20 items with photos and descriptions. Your theme, colours, and layout stay untouched.
                      </span>
                    </label>
                  ) : null}

                  {styledPrice ? (
                    <label
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                        padding: "12px",
                        borderRadius: "8px",
                        border:
                          effectivePackage === "styled"
                            ? "2px solid #141312"
                            : "1px solid #d9d2c9",
                        background: effectivePackage === "styled" ? "#faf9f7" : "#ffffff",
                        cursor: "pointer",
                      }}
                    >
                      <span
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                        }}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 650, fontSize: "14px", color: "#141312" }}>
                          <input
                            type="radio"
                            name="stall-setup-package"
                            value="styled"
                            checked={effectivePackage === "styled"}
                            onChange={() => setSelectedPackage("styled")}
                            style={{ width: "16px", height: "16px", accentColor: "#141312", margin: 0 }}
                          />
                          <span>Stall setup and styling</span>
                        </span>
                        <span
                          className="pc-sd-badge is-neutral"
                          style={{ borderRadius: "6px", fontSize: "12px" }}
                        >
                          {styledPrice.formatted}
                        </span>
                      </span>
                      <span style={{ fontSize: "13px", color: "#595650", lineHeight: 1.4 }}>
                        Up to 20 items with photos and descriptions, plus colours, fonts, banner, buttons, and theme sections.
                      </span>
                    </label>
                  ) : null}
                </div>
              </fieldset>

              <label htmlFor="stall-setup-notes" style={{ fontSize: "13px", fontWeight: 600, color: "#141312" }}>
                What should we add? <span style={{ fontWeight: 400, color: "#6b625d" }}>(optional)</span>
              </label>
              <textarea
                id="stall-setup-notes"
                rows={3}
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tell us about your items, colours, or links to your photos..."
                style={{
                  width: "100%",
                  fontSize: "16px",
                  padding: "10px 12px",
                  borderRadius: "6px",
                  border: "1px solid #d9d2c9",
                  background: "#ffffff",
                  color: "#141312",
                  resize: "vertical",
                }}
              />
              <div>
                <button
                  type="button"
                  className="pc-sd-btn is-primary"
                  style={{ borderRadius: "6px" }}
                  disabled={busy || !selectedPrice}
                  onClick={handleBook}
                >
                  <Wrench size={15} aria-hidden="true" />
                  <span>
                    {busy
                      ? "Opening checkout..."
                      : selectedPrice
                      ? `Book ${stallSetupPackageLabel(effectivePackage).toLowerCase()} (${selectedPrice.formatted})`
                      : "Book stall setup"}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <p className="pc-sd-hint">
              Stall setup booking is not open yet. Check back soon or message us if you need a hand.
            </p>
          )}
        </div>
      ) : null}

      {message ? (
        <p className={`pc-sd-message ${message.ok ? "is-ok" : "is-error"}`} role="status" style={{ marginTop: "10px" }}>
          {message.text}
        </p>
      ) : null}

      {history.length > 0 ? (
        <div style={{ marginTop: "16px", paddingTop: "14px", borderTop: "1px solid #ece7e1" }}>
          <h3
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "13px",
              fontWeight: 600,
              color: "#141312",
              margin: "0 0 8px",
            }}
          >
            <History size={14} aria-hidden="true" />
            <span>Team activity on your stall</span>
          </h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "6px" }}>
            {history.slice(0, 10).map((item) => (
              <li
                key={item.id}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  gap: "6px",
                  fontSize: "13px",
                  color: "#3a3531",
                }}
              >
                <span>{item.summary}</span>
                <span style={{ color: "#6b625d", fontSize: "12px" }}>{formatDateTime(item.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
