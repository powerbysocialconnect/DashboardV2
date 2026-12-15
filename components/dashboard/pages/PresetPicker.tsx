"use client";

import { useId, useState } from "react";
import { LayoutTemplate, X } from "lucide-react";
import type { PageSection } from "@/types/database";
import { ui } from "@/components/dashboard/dashboard-shell";
import { availablePresets, buildPreset, type PresetSketch } from "@/lib/pages/presets";

/** Small layout drawings for the picker cards. Shapes only, no words. */
function Sketch({ kind }: { kind: PresetSketch }) {
  const ink = "#2B2724";
  const soft = "#D9D3CD";
  const brand = "#8C7F76";
  const common = { width: "100%", height: "100%", viewBox: "0 0 160 96", "aria-hidden": true as const, focusable: false as const };
  switch (kind) {
    case "hero":
      return (
        <svg {...common}>
          <rect x="62" y="14" width="36" height="4" rx="2" fill={soft} />
          <rect x="30" y="24" width="100" height="12" rx="2" fill={ink} />
          <rect x="44" y="42" width="72" height="5" rx="2.5" fill={soft} />
          <rect x="0" y="58" width="160" height="38" fill={brand} />
          <rect x="58" y="70" width="44" height="14" rx="7" fill="none" stroke="#fff" strokeWidth="2" />
        </svg>
      );
    case "split":
      return (
        <svg {...common}>
          <rect x="12" y="12" width="64" height="72" rx="3" fill={soft} />
          <rect x="88" y="28" width="56" height="8" rx="2" fill={ink} />
          <rect x="88" y="44" width="60" height="4" rx="2" fill={soft} />
          <rect x="88" y="52" width="52" height="4" rx="2" fill={soft} />
          <rect x="88" y="60" width="56" height="4" rx="2" fill={soft} />
        </svg>
      );
    case "features":
      return (
        <svg {...common}>
          <rect x="50" y="12" width="60" height="7" rx="2" fill={ink} />
          {[20, 68, 116].map((x) => (
            <g key={x}>
              <circle cx={x + 12} cy="42" r="8" fill="none" stroke={ink} strokeWidth="2" />
              <rect x={x} y="58" width="24" height="4" rx="2" fill={ink} />
              <rect x={x - 4} y="66" width="32" height="3" rx="1.5" fill={soft} />
              <rect x={x} y="72" width="24" height="3" rx="1.5" fill={soft} />
            </g>
          ))}
        </svg>
      );
    case "faq":
      return (
        <svg {...common}>
          <rect x="14" y="10" width="64" height="7" rx="2" fill={ink} />
          {[28, 46, 64, 82].map((y) => (
            <g key={y}>
              <rect x="14" y={y} width="104" height="4" rx="2" fill={y === 28 ? ink : soft} />
              <path d={`M140 ${y} l4 4 l4 -4`} fill="none" stroke={ink} strokeWidth="1.5" />
              <line x1="14" x2="146" y1={y + 11} y2={y + 11} stroke={soft} />
            </g>
          ))}
        </svg>
      );
    case "reviews":
      return (
        <svg {...common}>
          <rect x="50" y="10" width="60" height="7" rx="2" fill={ink} />
          {[12, 60, 108].map((x) => (
            <g key={x}>
              <rect x={x} y="28" width="40" height="56" rx="3" fill="none" stroke={soft} strokeWidth="1.5" />
              <path d={`M${x + 8} 40 q3 -6 7 -6 M${x + 17} 40 q3 -6 7 -6`} fill="none" stroke={ink} strokeWidth="2" />
              <rect x={x + 7} y="50" width="26" height="3" rx="1.5" fill={soft} />
              <rect x={x + 7} y="57" width="22" height="3" rx="1.5" fill={soft} />
              <rect x={x + 7} y="70" width="16" height="3" rx="1.5" fill={ink} />
            </g>
          ))}
        </svg>
      );
    case "cta":
      return (
        <svg {...common}>
          <rect x="0" y="8" width="160" height="80" fill={brand} />
          <rect x="40" y="26" width="80" height="9" rx="2" fill="#fff" />
          <rect x="52" y="41" width="56" height="4" rx="2" fill="#EFEAE5" />
          <rect x="56" y="56" width="48" height="14" fill="none" stroke="#fff" strokeWidth="2" />
        </svg>
      );
    case "gallery":
      return (
        <svg {...common}>
          <rect x="50" y="8" width="60" height="7" rx="2" fill={ink} />
          {[0, 1, 2, 3].map((i) => (
            <rect key={`a${i}`} x={14 + i * 34} y="24" width="30" height="30" rx="2" fill={soft} />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <rect key={`b${i}`} x={14 + i * 34} y="58" width="30" height="30" rx="2" fill={soft} />
          ))}
        </svg>
      );
    case "newsletter":
      return (
        <svg {...common}>
          <rect x="44" y="10" width="72" height="8" rx="2" fill={ink} />
          <rect x="36" y="24" width="88" height="4" rx="2" fill={soft} />
          <rect x="0" y="40" width="160" height="48" fill={brand} />
          <rect x="60" y="56" width="40" height="14" rx="3" fill="none" stroke="#fff" strokeWidth="2" />
        </svg>
      );
  }
}

/**
 * "Ready-made sections": opens a grid of finished layouts. Picking one adds its parts to the
 * end of the page, empty and ready for the owner's own words and photos.
 */
export function PresetPicker({ onAdd }: { onAdd: (parts: PageSection[]) => void }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const presets = availablePresets();
  if (presets.length === 0) return null;

  return (
    <div className="mt-4 border-t border-[#E5E0DA] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Ready-made sections</p>
          <p className="text-sm text-[#6B625D]">A finished layout. Add one, then put in your own words and photos.</p>
        </div>
        <button type="button" className={ui.button} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
          {open ? <X className="h-4 w-4" /> : <LayoutTemplate className="h-4 w-4" />}
          {open ? "Close" : "Browse layouts"}
        </button>
      </div>
      {open && (
        <ul id={panelId} className="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4" aria-label="Ready-made sections">
          {presets.map((p) => {
            const Icon = p.icon;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    const parts = buildPreset(p);
                    if (parts) {
                      onAdd(parts);
                      setOpen(false);
                    }
                  }}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-lg border border-[#E5E0DA] bg-white text-left transition-colors hover:border-[#141312] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141312]"
                >
                  <span className="block aspect-[5/3] w-full border-b border-[#E5E0DA] bg-[#FAF8F6] p-3">
                    <Sketch kind={p.sketch} />
                  </span>
                  <span className="flex flex-1 flex-col gap-1 p-3">
                    <span className="flex items-center gap-2 text-sm font-semibold text-[#141312]">
                      <Icon className="h-4 w-4 shrink-0 text-[#6B625D]" aria-hidden="true" />
                      {p.name}
                    </span>
                    <span className="text-xs leading-snug text-[#6B625D]">{p.hint}</span>
                    <span className="mt-auto pt-2 text-xs font-semibold text-[#141312] underline-offset-4 group-hover:underline">Add to page</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
