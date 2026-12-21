"use client";

import React, { createContext, useContext } from "react";
import { AlertTriangle } from "lucide-react";
import {
  computePhoneCropRect,
  type StallBannerFocus,
  type StallImageSpec,
  type StallImageWarning,
} from "@/lib/stalls/imageSpecs";

export interface StallImageGuideContextValue {
  enabled: boolean;
  themeCode?: string;
  bannerFocus?: StallBannerFocus;
}

const StallImageGuideContext = createContext<StallImageGuideContextValue | null>(null);

export const StallImageGuideProvider = StallImageGuideContext.Provider;

export function useStallImageGuide(): StallImageGuideContextValue | null {
  return useContext(StallImageGuideContext);
}

/**
 * To-scale SVG outline diagram comparing what stays visible on a 1440px desktop
 * vs a 390px phone, plus the banner text safe zone. No emojis, crisp vector strokes.
 */
export function StallCropDiagram({
  spec,
  bannerFocus = "center",
}: {
  spec: StallImageSpec;
  bannerFocus?: StallBannerFocus;
}) {
  const frame = spec.cropDiagram;
  if (!frame) return null;

  const phone = computePhoneCropRect(frame, bannerFocus);
  // Keep a faithful to-scale viewBox capped at 320px wide.
  const vbW = 320;
  const vbH = Math.max(88, Math.min(200, Math.round((vbW * frame.desktopHeight) / frame.desktopWidth)));

  const px = (pct: number) => (pct / 100) * vbW;
  const py = (pct: number) => (pct / 100) * vbH;

  const phoneX = px(phone.xPct);
  const phoneY = py(phone.yPct);
  const phoneW = px(phone.wPct);
  const phoneH = py(phone.hPct);

  const safe = frame.safeZone;

  return (
    <div className="space-y-1.5 pt-1" data-testid={`stall-crop-diagram-${spec.id}`}>
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        className="block w-full h-auto rounded-md border border-border bg-muted/30"
        role="img"
        aria-label={`${frame.label}: desktop ${frame.desktopWidth} by ${frame.desktopHeight} pixels, phone ${frame.mobileWidth} by ${frame.mobileHeight} pixels`}
      >
        <title>{`${frame.label} guide`}</title>
        <desc>
          {`Outer frame shows the desktop view (${frame.desktopWidth}×${frame.desktopHeight} px). Highlighted box shows what stays visible on a 390 px phone (${frame.mobileWidth}×${frame.mobileHeight} px)${safe ? ". Dashed box marks the text safe zone." : "."}`}
        </desc>

        {/* Subtle desktop background hatch */}
        <rect x="0.5" y="0.5" width={vbW - 1} height={vbH - 1} rx="4" fill="#F1F5F9" stroke="#64748B" strokeWidth="1" />

        {/* Visible area on 390px phone */}
        <rect
          x={phoneX + 1}
          y={phoneY + 1}
          width={Math.max(8, phoneW - 2)}
          height={Math.max(8, phoneH - 2)}
          rx="3"
          fill="#E0E7FF"
          fillOpacity="0.82"
          stroke="#183B9C"
          strokeWidth="1.5"
        />

        {/* Banner text safe zone */}
        {safe ? (
          <rect
            x={px(safe.leftPct)}
            y={py(safe.topPct)}
            width={px(safe.widthPct)}
            height={py(safe.heightPct)}
            rx="3"
            fill="#FFFFFF"
            fillOpacity="0.55"
            stroke="#0F766E"
            strokeWidth="1.25"
            strokeDasharray="4 3"
          />
        ) : null}

        {/* Minimal non-overlapping inline labels with crisp pill backdrops */}
        {safe ? (
          <g>
            <rect x={px(safe.leftPct) + 5} y={py(safe.topPct) + 5} width="54" height="14" rx="3" fill="#FFFFFF" fillOpacity="0.92" />
            <text
              x={px(safe.leftPct) + 32}
              y={py(safe.topPct) + 15}
              textAnchor="middle"
              fill="#0F766E"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              Safe text
            </text>
          </g>
        ) : null}
        <g>
          <rect
            x={Math.min(vbW - 48, Math.max(4, phoneX + phoneW / 2 - 22))}
            y={vbH - 20}
            width="44"
            height="14"
            rx="3"
            fill="#FFFFFF"
            fillOpacity="0.92"
          />
          <text
            x={Math.min(vbW - 26, Math.max(26, phoneX + phoneW / 2))}
            y={vbH - 10}
            textAnchor="middle"
            fill="#183B9C"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            390 px
          </text>
        </g>
        <g>
          <rect x={vbW - 50} y={5} width="45" height="14" rx="3" fill="#FFFFFF" fillOpacity="0.92" />
          <text
            x={vbW - 27.5}
            y={15}
            textAnchor="middle"
            fill="#334155"
            fontSize="8.5"
            fontWeight="600"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            1440 px
          </text>
        </g>
      </svg>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-3 rounded-[2px] border border-slate-500 bg-slate-100" aria-hidden="true" />
          Desktop ({frame.desktopWidth} × {frame.desktopHeight})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-3 rounded-[2px] border border-[#183B9C] bg-[#E0E7FF]" aria-hidden="true" />
          Phone ({frame.mobileWidth} × {frame.mobileHeight})
        </span>
        {safe ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3 rounded-[2px] border border-dashed border-[#0F766E] bg-white" aria-hidden="true" />
            {safe.label}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Compact size guidance strip shown everywhere a stall owner uploads an image.
 */
export function StallImageSizeGuide({
  spec,
  bannerFocus,
  compact = false,
}: {
  spec: StallImageSpec;
  bannerFocus?: StallBannerFocus;
  compact?: boolean;
}) {
  return (
    <div
      className={`rounded-md border border-border/80 bg-muted/25 text-foreground ${
        compact ? "p-2 space-y-1.5" : "p-2.5 space-y-2"
      }`}
      data-testid={`stall-image-guide-${spec.id}`}
    >
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] leading-snug">
        <div>
          <dt className="text-muted-foreground">Recommended size</dt>
          <dd className="font-semibold tabular-nums">
            {spec.recommendedWidth} × {spec.recommendedHeight} px
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Shape</dt>
          <dd className="font-semibold">{spec.aspectLabel}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Formats</dt>
          <dd className="font-medium">{spec.formats}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Max size</dt>
          <dd className="font-medium">25 MB in · 4 MB saved</dd>
        </div>
      </dl>
      {!compact && <p className="text-[11px] leading-snug text-muted-foreground">{spec.cropNote}</p>}
      {!compact && spec.cropDiagram ? (
        <StallCropDiagram spec={spec} bannerFocus={bannerFocus} />
      ) : null}
    </div>
  );
}

/**
 * Non-blocking amber warning banner shown when an uploaded image is too small
 * or the wrong shape for its stall slot.
 */
export function StallImageWarnings({ warnings }: { warnings: StallImageWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <div
      role="status"
      data-testid="stall-image-warnings"
      className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] leading-snug text-amber-950"
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
      <ul className="space-y-1">
        {warnings.map((w) => (
          <li key={`${w.code}-${w.message}`}>{w.message}</li>
        ))}
      </ul>
    </div>
  );
}
