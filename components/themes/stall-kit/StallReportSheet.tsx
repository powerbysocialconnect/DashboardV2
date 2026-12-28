"use client";

import React, { useRef, useState } from "react";
import { STALL_REPORT_REASONS, type StallReportReason } from "@/lib/stalls/moderation";
import { useStall } from "./StallContext";
import { StallIcon } from "./StallIcons";
import { siteWords } from "@/lib/stalls/siteWords";
import { compressReportPhoto, MAX_REPORT_PHOTOS, sendBuyerReport } from "@/lib/stalls/reportClient";

interface StallReportSheetProps {
  open: boolean;
  onClose: () => void;
  productId?: string;
  title?: string;
}

interface PendingPhoto {
  id: string;
  previewUrl: string;
  file: File;
}

export function StallReportSheet({ open, onClose, productId, title }: StallReportSheetProps) {
  const { storeId, isPreview, look, stall } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [reason, setReason] = useState<StallReportReason>("not_received");
  const [details, setDetails] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (!open) return null;

  async function handlePickPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0) return;

    const remaining = MAX_REPORT_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`You can attach up to ${MAX_REPORT_PHOTOS} photos.`);
      return;
    }

    setError(null);
    const nextPhotos: PendingPhoto[] = [];
    for (const rawFile of picked.slice(0, remaining)) {
      if (!rawFile.type.startsWith("image/")) continue;
      const compressed = await compressReportPhoto(rawFile);
      nextPhotos.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        previewUrl: URL.createObjectURL(compressed),
        file: compressed,
      });
    }
    setPhotos((prev) => [...prev, ...nextPhotos].slice(0, MAX_REPORT_PHOTOS));
  }

  function removePhoto(id: string) {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isPreview || !storeId) {
      setError("Theme preview mode: reports are disabled here.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = await sendBuyerReport({
      storeId,
      productId,
      reason,
      details,
      orderNumber,
      reporterEmail,
      files: photos.map((p) => p.file),
    });
    if (result.ok) setSent(true);
    else setError(result.error);
    setSubmitting(false);
  }

  function handleClose() {
    for (const p of photos) URL.revokeObjectURL(p.previewUrl);
    setPhotos([]);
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
        <div className="pc-stall-sheet-handle" aria-hidden="true" />
        <div className="pc-stall-sheet-head">
          <h2 id="pc-stall-report-heading">{title || say(productId ? "Report item" : "Report stall")}</h2>
          <button type="button" className="pc-stall-sheet-close" onClick={handleClose} aria-label="Close report">
            <StallIcon set={look.iconSet} name="close" />
          </button>
        </div>

        {sent ? (
          <div className="pc-stall-sheet-body">
            <p className="pc-stall-sheet-status is-ok" role="status">
              {stall?.storeCheckout
                ? "Report received. Our moderation team reviews every report and acts if needed."
                : "Report received. Our moderation team reviews every report and will freeze payouts if needed."}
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
                autoComplete="off"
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
                autoComplete="email"
                value={reporterEmail}
                onChange={(e) => setReporterEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>

            <div className="pc-stall-field">
              <span>Photos (optional, up to {MAX_REPORT_PHOTOS})</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handlePickPhotos}
                className="pc-stall-sr-file"
                aria-label="Upload report photos"
              />
              {photos.length > 0 ? (
                <div className="pc-stall-photo-thumbs">
                  {photos.map((p, idx) => (
                    <div key={p.id} className="pc-stall-photo-thumb">
                      <img src={p.previewUrl} alt={`Report photo ${idx + 1}`} />
                      <button
                        type="button"
                        className="pc-stall-photo-remove"
                        onClick={() => removePhoto(p.id)}
                        aria-label={`Remove photo ${idx + 1}`}
                      >
                        <StallIcon set={look.iconSet} name="close" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
              {photos.length < MAX_REPORT_PHOTOS ? (
                <button
                  type="button"
                  className="pc-stall-photo-add"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {photos.length === 0
                    ? "Take or choose photos"
                    : `Add another photo (${photos.length}/${MAX_REPORT_PHOTOS})`}
                </button>
              ) : null}
            </div>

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
