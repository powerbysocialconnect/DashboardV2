"use client";

import React, { useEffect, useRef, useState } from "react";
import { Hash } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  filledNumberItems,
  formatCountUpValue,
  parseNumberForCountUp,
  readNumbersBar,
} from "@/lib/pages/parts/numbers_bar";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import type { PageSection } from "@/types/database";

function AnimatedStatValue({ value, countUp, active }: { value: string; countUp: boolean; active: boolean }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    setDisplay(value);
  }, [value]);

  useEffect(() => {
    if (!active || !countUp) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }
    const parsed = parseNumberForCountUp(value);
    if (!parsed) {
      setDisplay(value);
      return;
    }

    let frame = 0;
    const duration = 850;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      if (t < 1) {
        setDisplay(formatCountUpValue(parsed, eased));
        frame = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, countUp, value]);

  return <>{display}</>;
}

/** Numbers bar block: 2 to 4 key numbers or milestones with short labels. */
export function NumbersBarSection({ section }: { section: PageSection & Record<string, any> }) {
  const ctx = useStorefrontOptional();
  const isPreview = Boolean(ctx?.isPreview);
  const data = readNumbersBar(section);
  const filled = filledNumberItems(data.items);
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!data.countUp || filled.length === 0) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [data.countUp, filled.length]);

  if (filled.length === 0) {
    if (!isPreview || ctx?.store?.isShowcase) return null;
    return (
      <section className="mx-auto max-w-[1400px] px-6 py-10 md:px-[54px] md:py-14">
        <div className="mx-auto max-w-xl rounded-[var(--pc-radius)] border border-dashed border-[var(--pc-border)] bg-[var(--pc-surface)] px-6 py-8 text-center">
          <Hash className="mx-auto mb-2.5 h-6 w-6 text-[var(--pc-muted)]" aria-hidden="true" />
          <p className="text-sm font-medium text-[var(--pc-text)]">Add numbers and labels to show them here</p>
          <p className="mt-1 text-xs text-[var(--pc-muted)]">
            This part hides automatically on your live store until you fill in at least one item.
          </p>
        </div>
      </section>
    );
  }

  const mdCols =
    filled.length <= 2 ? "md:grid-cols-2" : filled.length === 3 ? "md:grid-cols-3" : "md:grid-cols-4";

  return (
    <section ref={ref} className="mx-auto max-w-[1400px] px-6 py-10 md:px-[54px] md:py-14">
      <div className={cn("grid grid-cols-2 gap-8 text-center [&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1", mdCols)}>
        {filled.map((item) => (
          <div key={item.id} className="px-2">
            <p className="pc-heading text-3xl font-black tracking-tight text-[var(--pc-text)] md:text-4xl lg:text-5xl">
              {item.value ? <AnimatedStatValue value={item.value} countUp={data.countUp} active={visible} /> : "—"}
            </p>
            {item.label && (
              <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--pc-muted)] md:text-sm">
                {item.label}
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
