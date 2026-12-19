"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export function moveInList<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Reorder a list by its grip button: drag with a mouse or finger, use the arrow keys,
 * or tap once to move one place earlier (the first one goes to the end).
 * Put data-reorder-group={group} and data-reorder-index on each row.
 */
export function useReorder(group: string, count: number, move: (from: number, to: number) => void) {
  const [dragging, setDragging] = useState<number | null>(null);
  const latestMove = useRef(move);
  const stopDrag = useRef<(() => void) | null>(null);

  useEffect(() => {
    latestMove.current = move;
  });
  useEffect(() => () => stopDrag.current?.(), []);

  function gripProps(index: number, label: string) {
    return {
      type: "button" as const,
      className: "pc-sd-icon-btn pc-sd-grip",
      "aria-label": `Move ${label}. Drag, or use the arrow keys.`,
      title: "Drag to reorder, or tap to move earlier",
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (event.button !== 0) return;
        let from = index;
        let moved = false;
        const onMove = (e: globalThis.PointerEvent) => {
          const row = document
            .elementFromPoint(e.clientX, e.clientY)
            ?.closest<HTMLElement>(`[data-reorder-group="${group}"]`);
          const to = row ? Number(row.dataset.reorderIndex) : from;
          if (Number.isNaN(to) || to === from) return;
          moved = true;
          latestMove.current(from, to);
          from = to;
          setDragging(to);
        };
        const stop = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", stop);
          stopDrag.current = null;
          setDragging(null);
        };
        const onUp = (e: globalThis.PointerEvent) => {
          stop();
          const tapped =
            !moved && Math.abs(e.clientX - event.clientX) < 6 && Math.abs(e.clientY - event.clientY) < 6;
          if (tapped && count > 1) latestMove.current(index, index === 0 ? count - 1 : index - 1);
        };
        stopDrag.current = stop;
        setDragging(index);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", stop);
      },
      onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        latestMove.current(index, index + step);
      },
    };
  }

  const rowProps = (index: number) => ({
    "data-reorder-group": group,
    "data-reorder-index": index,
    "data-dragging": dragging === index ? "" : undefined,
  });

  return { gripProps, rowProps };
}
