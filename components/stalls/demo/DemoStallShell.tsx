"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { DemoThemeOption } from "@/lib/stalls/demoStall";
import "./demo.css";

/**
 * Around the sample stall: a theme switcher on top and a sticky "Start your free stall" bar at the bottom.
 * Both sit outside the stall's own colours, so every theme looks the same around the edge.
 */
export function DemoStallShell({
  themes,
  current,
  children,
}: {
  themes: DemoThemeOption[];
  current: string;
  children: React.ReactNode;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft > 4, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);

  // Bring the current theme's chip into view (phones scroll the row; wide screens wrap, so nothing moves).
  useEffect(() => {
    const el = listRef.current;
    const active = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && active && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = Math.max(0, active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2);
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [current, measure]);

  const nudge = (dir: -1 | 1) => {
    const el = listRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: "smooth" });
  };

  return (
    <div className="pc-demo">
      <nav className="pc-demo-bar" aria-label="Try a theme">
        <span className="pc-demo-bar-label">Try a theme</span>
        <div className="pc-demo-scroller">
        <button type="button" className="pc-demo-arrow" data-dir="prev" hidden={!edges.start} onClick={() => nudge(-1)} aria-label="Show earlier themes">
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l-6 6 6 6" /></svg>
        </button>
        <ul className="pc-demo-themes" ref={listRef} onScroll={measure} data-start={edges.start} data-end={edges.end}>
          {themes.map((t) => (
            <li key={t.code}>
              <Link
                href={t.href}
                prefetch={false}
                className="pc-demo-theme"
                aria-current={t.code === current ? "page" : undefined}
                data-tier={t.tier.toLowerCase()}
              >
                <span>{t.name}</span>
                <span className="pc-demo-chip">{t.tierLabel}</span>
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" className="pc-demo-arrow" data-dir="next" hidden={!edges.end} onClick={() => nudge(1)} aria-label="Show more themes">
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 4l6 6-6 6" /></svg>
        </button>
        </div>
      </nav>

      {children}

      <div className="pc-demo-spacer" aria-hidden="true" />
      <aside className="pc-demo-cta" aria-label="Start your free stall">
        <p>
          <strong>Like it?</strong> It&apos;s free, with 0% seller fee.
        </p>
        <Link href="/register" className="pc-demo-cta-btn">
          <span>Start your free stall</span>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 10h11M11 5l5 5-5 5" />
          </svg>
        </Link>
      </aside>
    </div>
  );
}
