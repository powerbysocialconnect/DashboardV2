"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { SheetHostContext } from "@/components/stalls/sheetHost";
import { DashIcon } from "@/components/stalls/StallIcon";

/**
 * Dialog for the stall dashboard: a bottom sheet on phones, a centred box on wider screens.
 * The native <dialog> keeps focus inside, closes on Escape and gives focus back afterwards.
 */
export function StallSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [host, setHost] = useState<HTMLDialogElement | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={(el) => {
        dialog.current = el;
        if (el !== host) setHost(el);
      }}
      className="pc-sd-sheet"
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {open ? (
        <div className="pc-sd-sheet-body">
          <div className="pc-sd-sheet-handle" aria-hidden="true" />
          <div className="pc-sd-feature-head">
            <h2>{title}</h2>
            <button type="button" className="pc-sd-icon-btn" aria-label="Close" onClick={onClose}>
              <DashIcon name="close" />
            </button>
          </div>
          <SheetHostContext.Provider value={host}>{children}</SheetHostContext.Provider>
        </div>
      ) : null}
    </dialog>
  );
}

/** Yes or no question before something that cannot be undone. */
export function StallConfirm({
  open,
  title,
  body,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  /** Red confirm button for removing or leaving. */
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <StallSheet open={open} title={title} onClose={onClose}>
      <p>{body}</p>
      <div className="pc-sd-sheet-actions">
        <button type="button" className="pc-sd-btn is-secondary" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={danger ? "pc-sd-btn is-primary is-danger-fill" : "pc-sd-btn is-primary"}
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </StallSheet>
  );
}
