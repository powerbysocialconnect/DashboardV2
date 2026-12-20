"use client";

import React from "react";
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
  return (
    <div className="pc-demo">
      <nav className="pc-demo-bar" aria-label="Try a theme">
        <span className="pc-demo-bar-label">Try a theme</span>
        <ul className="pc-demo-themes">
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
