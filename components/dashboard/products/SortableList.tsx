"use client";

import { useLayoutEffect, useRef, type ReactNode, type KeyboardEvent, type PointerEvent } from "react";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Drag-to-reorder for short lists. Pointer events (mouse and touch) on the grip handle,
 * plus arrow keys on the focused handle for keyboard users.
 */
export function SortableList<T>({
  items,
  getKey,
  onReorder,
  renderItem,
  label,
  direction = "vertical",
  className,
  itemClassName,
}: {
  items: T[];
  getKey: (item: T, index: number) => string;
  onReorder: (next: T[]) => void;
  renderItem: (item: T, index: number, handle: ReactNode) => ReactNode;
  /** Accessible name for each handle, e.g. (item) => `Move ${item.value}`. */
  label: (item: T) => string;
  direction?: "vertical" | "horizontal";
  className?: string;
  itemClassName?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const dragFrom = useRef<number | null>(null);
  const itemsRef = useRef(items);
  useLayoutEffect(() => {
    itemsRef.current = items;
  });

  const indexAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-sortable-index]");
    if (!el || !listRef.current?.contains(el)) return null;
    return Number(el.dataset.sortableIndex);
  };

  const onPointerDown = (index: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragFrom.current = index;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (dragFrom.current === null) return;
    const to = indexAt(e.clientX, e.clientY);
    if (to === null || to === dragFrom.current) return;
    onReorder(moveItem(itemsRef.current, dragFrom.current, to));
    dragFrom.current = to;
  };
  const endDrag = () => {
    dragFrom.current = null;
  };

  const onKeyDown = (index: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const back = direction === "vertical" ? "ArrowUp" : "ArrowLeft";
    const fwd = direction === "vertical" ? "ArrowDown" : "ArrowRight";
    if (e.key !== back && e.key !== fwd) return;
    e.preventDefault();
    const to = e.key === back ? index - 1 : index + 1;
    if (to < 0 || to >= items.length) return;
    onReorder(moveItem(items, index, to));
    const list = listRef.current;
    requestAnimationFrame(() => list?.querySelector<HTMLButtonElement>(`[data-sortable-index="${to}"] [data-sortable-handle]`)?.focus());
  };

  return (
    <div
      ref={listRef}
      className={cn(direction === "vertical" ? "flex flex-col gap-2" : "flex flex-wrap gap-2", className)}
    >
      {items.map((item, index) => {
        const handle = (
          <button
            type="button"
            data-sortable-handle
            aria-label={`${label(item)} (use arrow keys)`}
            className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground hover:bg-muted active:cursor-grabbing"
            onPointerDown={onPointerDown(index)}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={onKeyDown(index)}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>
        );
        return (
          <div key={getKey(item, index)} data-sortable-index={index} className={cn("min-w-0", itemClassName)}>
            {renderItem(item, index, handle)}
          </div>
        );
      })}
    </div>
  );
}
