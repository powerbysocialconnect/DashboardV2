"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** A sideways row: one step per press, how far it has moved, and whether it can move at all. */
export function useRowScroll<T extends HTMLElement>(itemSelector: string, gap: number) {
  const ref = useRef<T>(null);
  const [state, setState] = useState({ start: true, end: true, share: 1, offset: 0 });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const share = el.scrollWidth > 0 ? Math.min(1, el.clientWidth / el.scrollWidth) : 1;
    const next = {
      start: el.scrollLeft <= 4,
      end: max <= 4 || el.scrollLeft >= max - 4,
      share,
      offset: max > 0 ? (el.scrollLeft / max) * (1 - share) : 0,
    };
    setState((old) => (old.start === next.start && old.end === next.end && old.share === next.share && old.offset === next.offset ? old : next));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [measure]);

  const move = (direction: -1 | 1, wrap = false) => {
    const el = ref.current;
    if (!el) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (wrap && state.end) {
      el.scrollTo({ left: 0, behavior });
      return;
    }
    const step = (el.querySelector<HTMLElement>(itemSelector)?.offsetWidth ?? 300) + gap;
    el.scrollBy({ left: direction * step, behavior });
  };

  return { ref, ...state, move, bar: { width: `${state.share * 100}%`, marginLeft: `${state.offset * 100}%` } };
}
