"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import "./chat.css";

/**
 * A bottom sheet on phones, a centred box on wider screens. The native <dialog> keeps focus inside,
 * closes on Escape and gives focus back. Colours come from the --chat-* variables of whatever holds it.
 */
export function ChatSheet({
  open,
  title,
  onClose,
  className = "",
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className={`pc-chat-sheet ${className}`.trim()}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {open ? (
        <div className="pc-chat-sheet-body">
          <div className="pc-chat-sheet-head">
            <h2>{title}</h2>
            <button type="button" className="pc-chat-icon" aria-label="Close" onClick={onClose}>
              <X aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
