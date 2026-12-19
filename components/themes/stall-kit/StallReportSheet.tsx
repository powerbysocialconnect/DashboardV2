"use client";

import React, { useState } from "react";
import { STALL_REPORT_REASONS, type StallReportReason } from "@/lib/stalls/moderation";
import { useStall } from "./StallContext";
import { StallIcon } from "./StallIcons";

interface StallReportSheetProps {
  open: boolean;
  onClose: () => void;
  productId?: string;
  title?: string;
}

export function StallReportSheet({ open, onClose, productId, title }: StallReportSheetProps) {
  const { storeId, isPreview, look } = useStall();
  const [reason, setReason] = useState<StallReportReason>("not_received");
  const [details, setDetails] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isPreview || !storeId) {
      setError("Theme preview mode: reports are disabled here.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/storefront/stalls/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId,
          productId: productId || null,
          reason,
          details,
          orderNumber,
          reporterEmail,
          photoUrl,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not send report. Please try again.");
      } else {
        setSent(true);
      }
    } catch {
      setError("Network error while sending report.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleClose() {
    setError(null);
    setSent(false);
    onClose();
  }

  return (
    <div
      className="pc-stall-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pc-stall-report-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="pc-stall-sheet">
        <div className="pc-stall-sheet-head">
          <h2 id="pc-stall-report-heading">{title || (productId ? "Report item" : "Report stall")}</h2>
          <button type="button" className="pc-stall-sheet-close" onClick={handleClose} aria-label="Close report">
            <StallIcon set={look.iconSet} name="close" />
          </button>
        </div>

        {sent ? (
          <div className="pc-stall-sheet-body">
            <p className="pc-stall-sheet-status is-ok" role="status">
              Report received. Our moderation team reviews every report and will freeze payouts if needed.
            </p>
            <button type="button" className="pc-stall-btn-primary" onClick={handleClose}>
              Done
            </button>
          </div>
        ) : (
          <form className="pc-stall-sheet-body" onSubmit={handleSubmit}>
            <label className="pc-stall-field">
              <span>What is the issue?</span>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as StallReportReason)}
                required
              >
                {STALL_REPORT_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="pc-stall-field">
              <span>Details</span>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Tell us what happened..."
                required={reason === "other"}
              />
            </label>

            <label className="pc-stall-field">
              <span>Order number (optional)</span>
              <input
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="e.g. order ID from your receipt"
              />
            </label>

            <label className="pc-stall-field">
              <span>Your email (optional, for updates)</span>
              <input
                type="email"
                inputMode="email"
                value={reporterEmail}
                onChange={(e) => setReporterEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>

            <label className="pc-stall-field">
              <span>Photo link (optional)</span>
              <input
                type="url"
                inputMode="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
              />
            </label>

            {error ? (
              <p className="pc-stall-sheet-status is-err" role="alert">
                {error}
              </p>
            ) : null}

            <div className="pc-stall-sheet-actions">
              <button type="button" className="pc-stall-btn-ghost" onClick={handleClose}>
                Cancel
              </button>
              <button type="submit" className="pc-stall-btn-primary" disabled={submitting}>
                {submitting ? "Sending..." : "Send report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
