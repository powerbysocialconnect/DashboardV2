"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { DemoThemeOption } from "@/lib/stalls/demoStall";
import { stallDashboardOrigin, stallRegisterHref } from "@/lib/stalls/stallEntry";
import "./demo.css";

const icon = {
  viewBox: "0 0 16 16",
  width: 16,
  height: 16,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/**
 * Around the sample stall: a theme menu on top and a fixed "Start your free stall" bar at the bottom.
 * Both sit outside the stall's own colours, so every theme looks the same around the edge.
 * House rule: no pill shapes (fully rounded buttons, chips, tabs or badges) here.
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
  const pickerRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const active = themes.find((t) => t.code === current);
  // A plain link, not a Next link: the demo is proxied from the dashboard host, so the register page is a full load.
  const dashboardOrigin = stallDashboardOrigin();
  const onDashboardHost = typeof window !== "undefined" && window.location.host === new URL(dashboardOrigin).host;
  const ctaHref = stallRegisterHref({ plan: "basic", theme: current, origin: onDashboardHost ? "" : dashboardOrigin });
  // One column per plan. The list arrives in plan order, so a new theme lands in the right column by itself.
  const groups = [...new Set(themes.map((t) => t.tierLabel))].map((label) => ({
    label,
    themes: themes.filter((t) => t.tierLabel === label),
  }));

  return (
    <div className="pc-demo">
      <div className="pc-demo-bar">
        <div className="pc-demo-frame">
          <p className="pc-demo-brand">
            <strong>PixeoCommerce</strong>
            <span>Stall demos</span>
          </p>
          <nav
            ref={pickerRef}
            className="pc-demo-picker"
            aria-label="Try a theme"
            onBlur={(e) => {
              // Tabbing past the last theme closes the menu. A click on empty space has no new focus target.
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
            }}
          >
            <button
              ref={triggerRef}
              type="button"
              className="pc-demo-trigger"
              aria-expanded={open}
              aria-controls="pc-demo-themes"
              onClick={() => setOpen((o) => !o)}
            >
              <span className="pc-demo-trigger-label">Try a theme</span>{" "}
              <strong>{active?.name}</strong>{" "}
              <span className="pc-demo-trigger-plan">{active?.tierLabel}</span>
              <svg {...icon}>
                <path d="m4 6 4 4 4-4" />
              </svg>
            </button>
            <div className="pc-demo-panel" id="pc-demo-themes" hidden={!open}>
              {groups.map((g, i) => (
                <div key={g.label}>
                  <p className="pc-demo-plan" id={`pc-demo-plan-${i}`}>
                    {g.label}
                  </p>
                  <ul aria-labelledby={`pc-demo-plan-${i}`}>
                    {g.themes.map((t) => (
                      <li key={t.code}>
                        <Link
                          href={t.href}
                          prefetch={false}
                          className="pc-demo-theme"
                          aria-current={t.code === current ? "page" : undefined}
                          onClick={() => setOpen(false)}
                        >
                          <span>{t.name}</span>
                          {t.code === current && (
                            <svg {...icon}>
                              <path d="m3 8 3 3 7-7" />
                            </svg>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </nav>
        </div>
      </div>

      {children}

      <div className="pc-demo-spacer" aria-hidden="true" />
      <aside className="pc-demo-cta" aria-label="Start your free stall">
        <div className="pc-demo-frame">
          <p>
            <strong>Like it?</strong> It&apos;s free, with 0% seller fee.
          </p>
          <a href={ctaHref} className="pc-demo-cta-btn">
            <span>Start your free stall</span>
            <svg {...icon}>
              <path d="M4 8h8m-4-4 4 4-4 4" />
            </svg>
          </a>
        </div>
      </aside>
    </div>
  );
}
