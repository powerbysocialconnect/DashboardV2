"use client";

import React, { useEffect, useRef, useState } from "react";
import { formatDateKey } from "@/lib/bookings/timezone";

export interface MenuOption {
  value: string;
  label: string;
}

export function OwnerMenuSelect({
  value,
  options,
  onChange,
  disabled = false,
  alignEnd = false,
  ariaLabel,
  placeholder = "Choose…",
}: {
  value: string;
  options: MenuOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  alignEnd?: boolean;
  ariaLabel: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = options.find((o) => o.value === value);

  return (
    <div ref={rootRef} className={`ob-menu-select ${alignEnd ? "is-end" : ""}`}>
      <button
        type="button"
        className="ob-menu-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((v) => !v)}
      >
        <span>{current ? current.label : placeholder}</span>
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="ob-menu-options" role="listbox" aria-label={ariaLabel}>
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={opt.value === value}
              className={opt.value === value ? "is-selected" : undefined}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function formatHumanDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return "Pick a date";
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function OwnerDatePicker({
  value,
  onChange,
  ariaLabel,
  alignEnd = false,
}: {
  value: string;
  onChange: (dateKey: string) => void;
  ariaLabel: string;
  alignEnd?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const initial = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split("-").map(Number)
    : (() => {
        const now = new Date();
        return [now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()];
      })();

  const [viewYear, setViewYear] = useState(initial[0]);
  const [viewMonth, setViewMonth] = useState(initial[1]); // 1..12

  // Always open on the month of the chosen date
  useEffect(() => {
    if (!open) return;
    setViewYear(initial[0]);
    setViewMonth(initial[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const firstDayOfMonth = new Date(Date.UTC(viewYear, viewMonth - 1, 1));
  const startDow = (firstDayOfMonth.getUTCDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
  const monthLabel = firstDayOfMonth.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const cells: Array<number | null> = [
    ...Array.from({ length: startDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth() + 1);
  }

  return (
    <div ref={rootRef} className={`ob-menu-select ${alignEnd ? "is-end" : ""}`}>
      <button
        type="button"
        className="ob-menu-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{formatHumanDate(value)}</span>
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 3v4m8-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
        </svg>
      </button>

      {open && (
        <div className="ob-date-popover" role="dialog" aria-label={ariaLabel}>
          <div className="ob-date-head">
            <button
              type="button"
              className="ob-btn-secondary ob-btn-square"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="m14 6-6 6 6 6" />
              </svg>
            </button>
            <strong>{monthLabel}</strong>
            <button
              type="button"
              className="ob-btn-secondary ob-btn-square"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="m10 6 6 6-6 6" />
              </svg>
            </button>
          </div>
          <div className="ob-date-weekdays">
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="ob-date-grid">
            {cells.map((day, idx) => {
              if (day === null) return <span key={`e-${idx}`} />;
              const dk = formatDateKey(viewYear, viewMonth, day);
              const selected = dk === value;
              return (
                <button
                  key={dk}
                  type="button"
                  className={`ob-date-day ${selected ? "is-selected" : ""}`}
                  aria-pressed={selected}
                  onClick={() => {
                    onChange(dk);
                    setOpen(false);
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function OwnerConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    cancelBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prevFocus?.focus?.();
    };
  }, [open, busy, onCancel]);

  if (!open) return null;
  return (
    <div className="ob-modal-backdrop" onClick={() => !busy && onCancel()}>
      <div
        className="ob-modal-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ob-confirm-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="ob-confirm-title" style={{ fontSize: 18, fontWeight: 650, margin: "0 0 8px" }}>
          {title}
        </h2>
        <p style={{ margin: "0 0 18px", color: "var(--ob-muted)", fontSize: 13 }}>{description}</p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button ref={cancelBtnRef} type="button" className="ob-btn-secondary" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className={danger ? "ob-btn ob-btn-danger-solid" : "ob-btn"}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function OwnerPhotoUpload({
  value,
  onChange,
  recommendedSize,
  safeZone,
  alt,
  aspect = "square",
  storeId,
}: {
  value: string;
  onChange: (url: string) => void;
  recommendedSize: string;
  safeZone: string;
  alt: string;
  aspect?: "square" | "landscape";
  storeId?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith("image/")) {
      setUploadError("Please choose a PNG, JPG, or WEBP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Image must be 5 MB or smaller.");
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (storeId) formData.append("storeId", storeId);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.url) {
        throw new Error(body.error || "Could not upload image.");
      }
      onChange(String(body.url));
    } catch (err: any) {
      setUploadError(err?.message || "Could not upload image.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <div className={`ob-photo${value ? " is-filled" : ""}`}>
        <div className={`ob-photo-frame${aspect === "landscape" ? " is-landscape" : ""}`}>
          {value ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value} alt={alt} />
              <i aria-hidden="true" />
            </>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <circle cx="9" cy="10" r="1.5" />
              <path d="m21 16-5-5-6 6" />
            </svg>
          )}
        </div>
        <div className="ob-photo-copy">
          <strong>{recommendedSize}</strong>
          <p>{safeZone}</p>
          <div className="ob-actions">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFile}
              style={{ display: "none" }}
              disabled={uploading}
            />
            <button
              type="button"
              className="ob-btn-secondary ob-btn-small"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? "Uploading…" : value ? "Replace" : "Upload photo"}
            </button>
            {value && (
              <button
                type="button"
                className="ob-btn-secondary ob-btn-small"
                disabled={uploading}
                onClick={() => onChange("")}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
      {uploadError && <span className="ob-field-error">{uploadError}</span>}
    </div>
  );
}

export interface RowMenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

export function OwnerRowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="ob-row-menu">
      <button
        type="button"
        className={`ob-btn-secondary ob-btn-square${open ? " is-active" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="5" cy="12" r="1" />
          <circle cx="12" cy="12" r="1" />
          <circle cx="19" cy="12" r="1" />
        </svg>
      </button>
      {open && (
        <div className="ob-menu-options" role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={item.danger ? "is-danger" : undefined}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
