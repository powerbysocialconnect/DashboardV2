"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { STALL_REPORT_REASONS, type StallReportReason } from "@/lib/stalls/moderation";
import { compressReportPhoto, MAX_REPORT_PHOTOS, sendBuyerReport } from "@/lib/stalls/reportClient";
import type { ShopKind } from "@/lib/stalls/shopKind";
import "./shop-report.css";

type ShopReportValue = { storeId: string; kind: ShopKind };

const ShopReportContext = createContext<ShopReportValue | null>(null);

/** Set by the storefront layout on a live shop that can be reported; previews and demos have none. */
export function ShopReportProvider({ storeId, kind, children }: ShopReportValue & { children: React.ReactNode }) {
  return <ShopReportContext.Provider value={{ storeId, kind }}>{children}</ShopReportContext.Provider>;
}

/** The quiet "Report" line: under an item when given its id, otherwise under the footer. */
export function ShopReportLink({ productId }: { productId?: string }) {
  const shop = useContext(ShopReportContext);
  const [open, setOpen] = useState(false);
  if (!shop) return null;
  return (
    <div className={productId ? "pc-report-line is-item" : "pc-report-line"}>
      <button type="button" className="pc-report-link" onClick={() => setOpen(true)}>
        {productId ? "Report this item" : `Report this ${shop.kind}`}
      </button>
      {open ? <ReportDialog {...shop} productId={productId} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function ReportDialog({ storeId, kind, productId, onClose }: ShopReportValue & { productId?: string; onClose: () => void }) {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [reason, setReason] = useState<StallReportReason>("not_received");
  const [details, setDetails] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const title = productId ? "Report item" : `Report ${kind}`;

  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  async function addPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith("image/"));
    e.target.value = "";
    const next = await Promise.all(
      picked.slice(0, MAX_REPORT_PHOTOS - photos.length).map(async (raw) => {
        const file = await compressReportPhoto(raw);
        return { file, url: URL.createObjectURL(file) };
      })
    );
    setPhotos((prev) => [...prev, ...next].slice(0, MAX_REPORT_PHOTOS));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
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

  return (
    <div
      className="pc-report-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="pc-report-panel">
        <div className="pc-report-head">
          <h2>{title}</h2>
          <button type="button" className="pc-report-close" onClick={onClose} aria-label="Close report">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {sent ? (
          <div className="pc-report-body">
            <p role="status">Report received. Our moderation team reviews every report and acts if needed.</p>
            <button type="button" className="pc-report-primary" onClick={onClose}>
              Done
            </button>
          </div>
        ) : (
          <form className="pc-report-body" onSubmit={submit}>
            <fieldset className="pc-report-reasons">
              <legend>What is the issue?</legend>
              {STALL_REPORT_REASONS.map((r) => (
                <label key={r.value}>
                  <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} />
                  <span>{r.label}</span>
                </label>
              ))}
            </fieldset>
            <label className="pc-report-field">
              <span>Details</span>
              <textarea rows={3} value={details} required={reason === "other"} placeholder="Tell us what happened" onChange={(e) => setDetails(e.target.value)} />
            </label>
            <label className="pc-report-field">
              <span>Order number (optional)</span>
              <input type="text" autoComplete="off" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
            </label>
            <label className="pc-report-field">
              <span>Your email (optional, for updates)</span>
              <input type="email" autoComplete="email" value={reporterEmail} onChange={(e) => setReporterEmail(e.target.value)} />
            </label>
            <div className="pc-report-field">
              <span>Photos (optional, up to {MAX_REPORT_PHOTOS})</span>
              <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={addPhotos} aria-label="Upload report photos" />
              {photos.length > 0 ? (
                <div className="pc-report-thumbs">
                  {photos.map((p, i) => (
                    <div key={p.url}>
                      <img src={p.url} alt={`Report photo ${i + 1}`} />
                      <button
                        type="button"
                        aria-label={`Remove photo ${i + 1}`}
                        onClick={() => {
                          URL.revokeObjectURL(p.url);
                          setPhotos((prev) => prev.filter((x) => x.url !== p.url));
                        }}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
              {photos.length < MAX_REPORT_PHOTOS ? (
                <button type="button" className="pc-report-secondary" onClick={() => fileInput.current?.click()}>
                  {photos.length === 0 ? "Take or choose photos" : `Add another photo (${photos.length}/${MAX_REPORT_PHOTOS})`}
                </button>
              ) : null}
            </div>
            {error ? (
              <p className="pc-report-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="pc-report-actions">
              <button type="button" className="pc-report-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="pc-report-primary" disabled={submitting}>
                {submitting ? "Sending..." : "Send report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
