"use client";

import { useRef, useState } from "react";

/**
 * Smooth pointer drag (mouse and touch) for one flat list, the same feel as the Menus page.
 * The list order stays put while dragging: the grabbed row follows the pointer and the other rows
 * glide out of its way, then the new order is reported once, on drop.
 * Every row needs `data-drag-group={group}`; the grip calls `startDrag(index)` on pointer down.
 */
export function useSmoothReorder(group: string, onReorder: (from: number, to: number) => void) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const busy = useRef(false);
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const startDrag = (index: number) => (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (busy.current) return;
    e.preventDefault();
    const rows = Array.from(document.querySelectorAll<HTMLElement>(`[data-drag-group="${CSS.escape(group)}"]`));
    const self = rows[index];
    if (!self) return;
    busy.current = true;
    setDragIndex(index);
    const sy0 = window.scrollY;
    const rects = rows.map((r) => {
      const b = r.getBoundingClientRect();
      return { top: b.top + sy0, h: b.height };
    });
    const gap = rows.length > 1 ? Math.max(0, rects[1].top - rects[0].top - rects[0].h) : 8;
    const step = rects[index].h + gap;
    const startY = e.clientY + sy0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const glide = reduce ? "none" : "transform 200ms cubic-bezier(.2,.8,.2,1)";
    rows.forEach((r, j) => {
      r.style.transition = j === index ? "none" : glide;
      r.style.willChange = "transform";
    });
    self.style.position = "relative";
    self.style.zIndex = "20";
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";

    let lastY = e.clientY;
    let target = index;
    let raf = 0;
    const update = () => {
      const dy = lastY + window.scrollY - startY;
      self.style.transform = `translate3d(0, ${dy}px, 0) scale(1.01)`;
      const centre = rects[index].top + rects[index].h / 2 + dy;
      let t = index;
      for (let j = 0; j < rects.length; j++) {
        if (j === index) continue;
        const mid = rects[j].top + rects[j].h / 2;
        if (j > index && centre > mid) t = Math.max(t, j);
        if (j < index && centre < mid) t = Math.min(t, j);
      }
      target = t;
      rows.forEach((r, j) => {
        if (j === index) return;
        const shift = j > index && j <= t ? -step : j < index && j >= t ? step : 0;
        r.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : "";
      });
    };
    // keep scrolling while the pointer rests near the top or bottom edge
    const tick = () => {
      const edge = 80;
      const speed = lastY < edge ? -(edge - lastY) / 5 : lastY > window.innerHeight - edge ? (lastY - (window.innerHeight - edge)) / 5 : 0;
      if (speed) {
        window.scrollBy(0, speed);
        update();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const move = (ev: PointerEvent) => {
      lastY = ev.clientY;
      update();
    };
    const end = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      const finish = () => {
        rows.forEach((r) => {
          r.style.transition = "";
          r.style.transform = "";
          r.style.willChange = "";
          r.style.position = "";
          r.style.zIndex = "";
        });
        busy.current = false;
        setDragIndex(null);
        if (target !== index) onReorderRef.current(index, target);
      };
      // settle the grabbed row into its new slot, then report the order
      let slot = 0;
      if (target > index) for (let j = index + 1; j <= target; j++) slot += rects[j].h + (step - rects[index].h);
      else for (let j = target; j < index; j++) slot -= rects[j].h + (step - rects[index].h);
      if (reduce) return finish();
      self.style.transition = "transform 160ms cubic-bezier(.2,.8,.2,1)";
      self.style.transform = `translate3d(0, ${slot}px, 0)`;
      window.setTimeout(finish, 170);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  return { dragIndex, startDrag };
}
