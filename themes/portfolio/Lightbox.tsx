"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { PortfolioImage } from "./projects";

const FOCUSABLE = 'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

export interface LightboxLabels {
  close: string;
  previous: string;
  next: string;
}

/**
 * Full-size view of a project's pictures, for the Entry plan where projects have no page of their own.
 * Keyboard: Esc closes, left and right arrows move, Tab stays inside. Focus returns to what opened it.
 */
export default function Lightbox({
  title,
  caption,
  images,
  labels,
  onClose,
}: {
  title: string;
  caption?: string;
  images: PortfolioImage[];
  labels: LightboxLabels;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const count = images.length;

  const move = useCallback(
    (step: number) => setIndex((now) => (count ? (now + step + count) % count : 0)),
    [count]
  );

  useEffect(() => {
    opener.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Tab") {
      const nodes = Array.from(dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  const current = images[index];
  return (
    <div className="lb" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="lb-box" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={dialog} onKeyDown={onKeyDown}>
        <button type="button" className="lb-btn lb-close" onClick={onClose} aria-label={labels.close}>
          <X className="ic" aria-hidden />
        </button>
        {current?.src ? <img className="lb-img" src={current.src} alt={current.alt} /> : null}
        <div className="lb-bar">
          <div>
            <p className="lb-title">{title}</p>
            {caption ? <p className="lb-cap">{caption}</p> : null}
          </div>
          {count > 1 ? (
            <div className="lb-nav">
              <button type="button" className="lb-btn" onClick={() => move(-1)} aria-label={labels.previous}>
                <ChevronLeft className="ic" aria-hidden />
              </button>
              <span className="lb-count" aria-live="polite">
                {index + 1} / {count}
              </span>
              <button type="button" className="lb-btn" onClick={() => move(1)} aria-label={labels.next}>
                <ChevronRight className="ic" aria-hidden />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
