"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { DemoThemeOption, DemoTier } from "@/lib/stalls/demoStall";
import { STALL_PLAN_LIMITS, type StallPlanTier } from "@/lib/stalls/plans";
import {
  PIXEO_SITE_URL,
  PIXEO_STALLS_PLANS_URL,
  stallDashboardOrigin,
  stallRegisterHref,
} from "@/lib/stalls/stallEntry";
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

const TIER_TO_PLAN: Record<DemoTier, StallPlanTier> = {
  Free: "basic",
  Plus: "plus",
  Pro: "pro",
};

function formatMonthlyPrice(price: number): string {
  return `£${price.toFixed(2)}`;
}

function getTierCta(tier: DemoTier) {
  const plan = TIER_TO_PLAN[tier];
  if (plan === "plus") {
    const price = formatMonthlyPrice(STALL_PLAN_LIMITS.plus.priceMonthly);
    return {
      plan,
      copy: `Included with Plus, ${price} a month`,
      detail: "0% seller fee.",
      buttonLabel: "Start with Plus",
    };
  }
  if (plan === "pro") {
    const price = formatMonthlyPrice(STALL_PLAN_LIMITS.pro.priceMonthly);
    return {
      plan,
      copy: `Included with Pro, ${price} a month`,
      detail: "0% seller fee.",
      buttonLabel: "Start with Pro",
    };
  }
  return {
    plan,
    copy: "It's free, with 0% seller fee.",
    detail: "",
    buttonLabel: "Start your free stall",
  };
}

/**
 * Around the sample stall: a theme menu on top and a fixed plan-matched CTA bar at the bottom.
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
  const tier: DemoTier = active?.tier ?? "Free";
  const cta = getTierCta(tier);
  // Plain <a> links, not Next links: the demo is proxied from the dashboard host, so navigating away is a full load.
  // Always the absolute dashboard origin (from config, not window), so the server and client render the same href.
  const ctaHref = stallRegisterHref({ plan: cta.plan, theme: current, origin: stallDashboardOrigin() });
  const homeHref = `${PIXEO_SITE_URL}/`;
  // One column per plan. The list arrives in plan order, so a new theme lands in the right column by itself.
  const groups = [...new Set(themes.map((t) => t.tierLabel))].map((label) => ({
    label,
    themes: themes.filter((t) => t.tierLabel === label),
  }));

  return (
    <div className="pc-demo">
      <div className="pc-demo-bar">
        <div className="pc-demo-frame">
          <div className="pc-demo-left">
            <a href={homeHref} className="pc-demo-home" aria-label="Back to PixeoCommerce">
              <svg {...icon}>
                <path d="M12 8H4m4-4L4 8l4 4" />
              </svg>
              <strong>PixeoCommerce</strong>
            </a>
            <span className="pc-demo-brand-sub">Stall demos</span>
          </div>
          <div className="pc-demo-right">
            <a href={PIXEO_STALLS_PLANS_URL} className="pc-demo-plans-link pc-demo-plans-top">
              See plans
            </a>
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
                <strong className="pc-demo-trigger-name">{active?.name}</strong>{" "}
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
      </div>

      {children}

      <div className="pc-demo-spacer" aria-hidden="true" />
      <aside className="pc-demo-cta" aria-label={cta.buttonLabel}>
        <div className="pc-demo-frame">
          <p className="pc-demo-cta-copy">
            <strong>Like it?</strong> {cta.copy}
            {cta.detail ? <span className="pc-demo-cta-detail"> &middot; {cta.detail}</span> : null}
          </p>
          <div className="pc-demo-cta-actions">
            <a href={PIXEO_STALLS_PLANS_URL} className="pc-demo-plans-link pc-demo-plans-bottom">
              See plans
            </a>
            <a href={ctaHref} className="pc-demo-cta-btn">
              <span>{cta.buttonLabel}</span>
              <svg {...icon}>
                <path d="M4 8h8m-4-4 4 4-4 4" />
              </svg>
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}
