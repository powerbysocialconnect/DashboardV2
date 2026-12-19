"use client";

import { useEffect, type RefObject } from "react";
import { nextFocusIndex } from "@/lib/storefront/searchPanelState";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Dialog rules for a slide-in panel: focus moves in, Esc closes, Tab stays inside, focus returns. */
export function useDialogKeys(open: boolean, ref: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    const frame = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(frame);
      if (before instanceof HTMLElement && document.contains(before)) before.focus({ preventScroll: true });
    };
  }, [open, ref]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((n) => n.offsetParent !== null);
      const active = document.activeElement;
      const current = nodes.indexOf(active as HTMLElement);
      const next = nextFocusIndex(nodes.length, current, e.shiftKey);
      if (next < 0) return;
      if (current < 0 || (e.shiftKey && active === nodes[0]) || (!e.shiftKey && active === nodes[nodes.length - 1])) {
        e.preventDefault();
        nodes[next]?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, ref, close]);
}
