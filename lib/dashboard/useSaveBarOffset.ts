"use client";

import { useEffect, useState } from "react";

/**
 * Save bars at the bottom of a dashboard page carry `data-save-bar`. While one is
 * showing at the bottom edge of the screen, floating buttons (the Messages button)
 * use this height to sit above it instead of covering its Save button.
 */
export const SAVE_BAR_ATTR = "data-save-bar";

/** Height in px of the save bar now covering the bottom of the screen, 0 if none. */
export function measureSaveBarOffset(
  doc: Document = document,
  viewportHeight = window.innerHeight,
  viewportWidth = window.innerWidth
): number {
  let offset = 0;
  doc.querySelectorAll<HTMLElement>(`[${SAVE_BAR_ATTR}]`).forEach((el) => {
    if (el.hidden || el.closest("[hidden]")) return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) return;
    // Lift above any fixed or sticky bottom save bar that overlaps the floating Messages button zone.
    if (rect.bottom < viewportHeight - 80 || rect.top >= viewportHeight) return;
    // a narrow bar on the left (editor side panel) never reaches the button on the right
    if (rect.right < viewportWidth - 120) return;
    offset = Math.max(offset, Math.ceil(viewportHeight - rect.top));
  });
  return offset;
}

export function useSaveBarOffset(enabled = true): number {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setOffset(measureSaveBarOffset()));
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["hidden", "class", "style", SAVE_BAR_ATTR],
    });
    window.addEventListener("scroll", update, { passive: true, capture: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, [enabled]);

  return offset;
}
