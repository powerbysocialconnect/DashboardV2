"use client";

import React, { useState } from "react";
import { ArrowUpRight, Check, Eye, Lock, RotateCcw } from "lucide-react";
import { useStallSay } from "@/components/stalls/useActiveStall";

export type StallPlanTier = "basic" | "plus" | "pro";

export type StallButtonStyleValue =
  | "pill"
  | "rounded"
  | "soft"
  | "outline"
  | "square"
  | "hard-shadow"
  | "text";

export type StallButtonPackValue = "none" | "mochi-cat";

export interface StallButtonOption {
  value: StallButtonStyleValue;
  label: string;
  hint: string;
  minTier: StallPlanTier;
  previewClass: string;
}

export const STALL_BASIC_BUTTON_OPTIONS: readonly StallButtonOption[] = [
  {
    value: "pill",
    label: "Classic Pill",
    hint: "Full rounded ends",
    minTier: "basic",
    previewClass: "rounded-full bg-[#181819] text-white border border-[#181819]",
  },
  {
    value: "rounded",
    label: "Clean Rounded",
    hint: "Soft 8px corners",
    minTier: "basic",
    previewClass: "rounded-lg bg-[#181819] text-white border border-[#181819]",
  },
  {
    value: "soft",
    label: "Soft Neutral",
    hint: "Tinted gentle fill",
    minTier: "basic",
    previewClass: "rounded-xl bg-[#EEF2FF] text-[#183B9C] border border-[#C7D2FE]",
  },
];

export const STALL_PLUS_BUTTON_OPTIONS: readonly StallButtonOption[] = [
  {
    value: "outline",
    label: "Outline",
    hint: "Crisp hairline border",
    minTier: "plus",
    previewClass: "rounded-lg bg-white text-[#181819] border-[1.5px] border-[#181819]",
  },
  {
    value: "square",
    label: "Square",
    hint: "Sharp editorial edges",
    minTier: "plus",
    previewClass: "rounded-none bg-[#181819] text-white border border-[#181819]",
  },
  {
    value: "hard-shadow",
    label: "Hard shadow",
    hint: "Bold offset press",
    minTier: "plus",
    previewClass:
      "rounded-md bg-[#181819] text-white border border-[#181819] shadow-[3px_3px_0_#763249]",
  },
  {
    value: "text",
    label: "Underlined text",
    hint: "Minimal link action",
    minTier: "plus",
    previewClass:
      "rounded-none bg-transparent text-[#181819] border-0 underline underline-offset-4 px-1",
  },
];

export const STALL_PRO_PACK_LABELS = [
  "Add to cart",
  "Buy",
  "Make offer",
  "Message seller",
] as const;

const TIER_RANK: Record<StallPlanTier, number> = {
  basic: 0,
  plus: 1,
  pro: 2,
};

function isTierUnlocked(currentTier: StallPlanTier, minTier: StallPlanTier): boolean {
  return TIER_RANK[currentTier] >= TIER_RANK[minTier];
}

function planLabel(tier: StallPlanTier): string {
  if (tier === "pro") return "Pro";
  if (tier === "plus") return "Plus";
  return "Basic";
}

function upgradeHref(tier: "plus" | "pro"): string {
  return `/dashboard/stall/plan?plan=${tier}`;
}

export interface StallButtonTierPickerProps {
  /** Currently saved button style token. */
  value: string;
  /** Currently saved optional button pack (Pro-only packs like "mochi-cat"). */
  buttonPack?: StallButtonPackValue;
  /** Stall owner's active plan tier. */
  tier?: StallPlanTier;
  /** Called only when selecting an unlocked button style. */
  onChange: (value: StallButtonStyleValue) => void;
  /** Called only when selecting an unlocked button pack (Pro). */
  onPackChange?: (pack: StallButtonPackValue) => void;
  /** Optional callback to apply a locked option in the live preview without saving it. */
  onPreviewChange?: (preview: { style?: StallButtonStyleValue; pack?: StallButtonPackValue } | null) => void;
  /** Optional external preview state; otherwise managed internally. */
  previewing?: { label: string; requiredTier: "plus" | "pro" } | null;
}

/**
 * Tier-aware visual Button Style picker for PixeoCommerce stalls.
 * - Basic: free preset list only (no customising).
 * - Plus: unlocks Outline, Square, Hard shadow, and Underlined text.
 * - Pro: unlocks everything including Mochi Cat cat-style buttons.
 * Locked options stay visible, show a crisp Lock icon + Upgrade link, and can be
 * previewed safely without ever saving.
 */
export function StallButtonTierPicker({
  value,
  buttonPack = "none",
  tier = "basic",
  onChange,
  onPackChange,
  onPreviewChange,
  previewing: externalPreview,
}: StallButtonTierPickerProps) {
  const say = useStallSay();
  const [localPreview, setLocalPreview] = useState<{
    label: string;
    requiredTier: "plus" | "pro";
    style?: StallButtonStyleValue;
    pack?: StallButtonPackValue;
  } | null>(null);

  const activePreview = externalPreview ?? localPreview;
  const plusUnlocked = isTierUnlocked(tier, "plus");
  const proUnlocked = isTierUnlocked(tier, "pro");

  function handleLockedStylePreview(opt: StallButtonOption) {
    const reqTier = opt.minTier === "pro" ? "pro" : "plus";
    const next = { label: opt.label, requiredTier: reqTier as "plus" | "pro", style: opt.value };
    setLocalPreview(next);
    onPreviewChange?.({ style: opt.value });
  }

  function handleLockedPackPreview() {
    const next = {
      label: "Mochi Cat buttons",
      requiredTier: "pro" as const,
      pack: "mochi-cat" as const,
    };
    setLocalPreview(next);
    onPreviewChange?.({ pack: "mochi-cat" });
  }

  function clearPreview() {
    setLocalPreview(null);
    onPreviewChange?.(null);
  }

  function selectUnlockedStyle(opt: StallButtonOption) {
    clearPreview();
    onChange(opt.value);
  }

  function selectUnlockedPack(pack: StallButtonPackValue) {
    clearPreview();
    onPackChange?.(pack);
  }

  return (
    <div className="space-y-4" data-testid="stall-button-tier-picker" data-tier={tier}>
      {/* Active non-saving preview notice */}
      {activePreview ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-dashed border-[#763249] bg-[#FDF4F6] p-3 text-xs text-[#321923]"
          data-testid="stall-button-preview-banner"
        >
          <div className="flex items-start gap-2">
            <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#763249]" aria-hidden="true" />
            <p className="leading-snug">
              <strong className="font-semibold">Previewing {activePreview.label}</strong> (
              {planLabel(activePreview.requiredTier)} only) — {say("not saved to your stall.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={clearPreview}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#DDBEC2] bg-white px-3 text-xs font-semibold text-[#321923] hover:bg-[#F5DDE0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#763249]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset preview</span>
            </button>
            <a
              href={upgradeHref(activePreview.requiredTier)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#181819] px-3 text-xs font-semibold text-white hover:bg-[#2F2F31] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181819]"
            >
              <span>Upgrade to {planLabel(activePreview.requiredTier)}</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : null}

      {/* Free presets (Basic, Plus, Pro) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#171715]">Free presets</span>
          <span className="inline-flex items-center rounded-full bg-[#E3F1E6] px-2 py-0.5 text-[11px] font-semibold text-[#1D5A31]">
            Included on Basic
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {STALL_BASIC_BUTTON_OPTIONS.map((opt) => {
            const selected = value === opt.value && buttonPack !== "mochi-cat" && !localPreview;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={selected}
                onClick={() => selectUnlockedStyle(opt)}
                data-testid={`button-style-option-${opt.value}`}
                className={`flex min-h-[60px] flex-col items-start justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181819] ${
                  selected
                    ? "border-[#171715] bg-[#F7F6F3] shadow-[inset_0_0_0_1px_#171715]"
                    : "border-[#DDDBD5] bg-white hover:border-[#8B857D]"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`inline-flex h-6 items-center px-2.5 text-[11px] font-semibold leading-none ${opt.previewClass}`}
                    aria-hidden="true"
                  >
                    Buy
                  </span>
                  {selected ? (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#171715] text-white">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  ) : null}
                </div>
                <span className="block">
                  <span className="block text-xs font-semibold text-[#171715]">{opt.label}</span>
                  <span className="block text-[11px] text-[#5F5B54]">{opt.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
        {tier === "basic" ? (
          <p className="text-[11px] leading-snug text-[#5F5B54]">
            {say("Basic stalls pick from these free button presets. Colours follow your stall palette.")}
          </p>
        ) : null}
      </div>

      {/* Plus shapes & styles */}
      <div className="space-y-2 border-t border-[#E6E4DF] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#171715]">Plus styles</span>
          {plusUnlocked ? (
            <span className="inline-flex items-center rounded-full bg-[#E3F1E6] px-2 py-0.5 text-[11px] font-semibold text-[#1D5A31]">
              Unlocked
            </span>
          ) : (
            <a
              href={upgradeHref("plus")}
              className="inline-flex items-center gap-1 rounded-full border border-[#D6D1C8] bg-[#EFECE6] px-2 py-0.5 text-[11px] font-semibold text-[#2F2C27] hover:border-[#171715]"
            >
              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Upgrade to Plus</span>
            </a>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2">
          {STALL_PLUS_BUTTON_OPTIONS.map((opt) => {
            const unlocked = isTierUnlocked(tier, opt.minTier);
            const selected = unlocked && value === opt.value && buttonPack !== "mochi-cat";
            const isPreviewed = !unlocked && localPreview?.style === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={unlocked ? selected : undefined}
                aria-disabled={!unlocked ? "true" : undefined}
                onClick={() => (unlocked ? selectUnlockedStyle(opt) : handleLockedStylePreview(opt))}
                data-testid={`button-style-option-${opt.value}`}
                data-locked={!unlocked ? "true" : undefined}
                className={`flex min-h-[60px] flex-col items-start justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181819] ${
                  selected
                    ? "border-[#171715] bg-[#F7F6F3] shadow-[inset_0_0_0_1px_#171715]"
                    : isPreviewed
                      ? "border-dashed border-[#763249] bg-[#FDF4F6]"
                      : unlocked
                        ? "border-[#DDDBD5] bg-white hover:border-[#8B857D]"
                        : "border-[#E3DFD7] bg-[#FAF9F7] opacity-90 hover:border-[#763249]"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`inline-flex h-6 items-center px-2.5 text-[11px] font-semibold leading-none ${opt.previewClass} ${
                      !unlocked ? "opacity-75" : ""
                    }`}
                    aria-hidden="true"
                  >
                    Buy
                  </span>
                  {selected ? (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#171715] text-white">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  ) : !unlocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFECE6] px-1.5 py-0.5 text-[10px] font-semibold text-[#2F2C27]">
                      <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>{isPreviewed ? "Previewing" : "Plus"}</span>
                    </span>
                  ) : null}
                </div>
                <span className="block">
                  <span className="block text-xs font-semibold text-[#171715]">{opt.label}</span>
                  <span className="block text-[11px] text-[#5F5B54]">
                    {unlocked ? opt.hint : "Tap to preview (not saved)"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pro extras (Mochi Cat cat-style buttons) */}
      <div className="space-y-2 border-t border-[#E6E4DF] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#171715]">Pro button packs</span>
          {proUnlocked ? (
            <span className="inline-flex items-center rounded-full bg-[#E3F1E6] px-2 py-0.5 text-[11px] font-semibold text-[#1D5A31]">
              Unlocked
            </span>
          ) : (
            <a
              href={upgradeHref("pro")}
              className="inline-flex items-center gap-1 rounded-full border border-[#D6D1C8] bg-[#EFECE6] px-2 py-0.5 text-[11px] font-semibold text-[#2F2C27] hover:border-[#171715]"
            >
              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Upgrade to Pro</span>
            </a>
          )}
        </div>

        <button
          type="button"
          aria-pressed={proUnlocked ? buttonPack === "mochi-cat" : undefined}
          aria-disabled={!proUnlocked ? "true" : undefined}
          onClick={() => (proUnlocked ? selectUnlockedPack(buttonPack === "mochi-cat" ? "none" : "mochi-cat") : handleLockedPackPreview())}
          data-testid="button-pack-option-mochi-cat"
          data-locked={!proUnlocked ? "true" : undefined}
          className={`flex w-full flex-col gap-2.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181819] ${
            proUnlocked && buttonPack === "mochi-cat"
              ? "border-[#171715] bg-[#F7F6F3] shadow-[inset_0_0_0_1px_#171715]"
              : !proUnlocked && localPreview?.pack === "mochi-cat"
                ? "border-dashed border-[#763249] bg-[#FDF4F6]"
                : proUnlocked
                  ? "border-[#DDDBD5] bg-white hover:border-[#8B857D]"
                  : "border-[#E3DFD7] bg-[#FAF9F7] opacity-95 hover:border-[#763249]"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-semibold text-[#171715]">Mochi Cat buttons</span>
              <span className="block text-[11px] text-[#5F5B54]">
                {proUnlocked
                  ? say("Cat-ear action buttons across your stall.")
                  : say("Tap to preview on your stall (Pro only, not saved).")}
              </span>
            </div>
            {proUnlocked && buttonPack === "mochi-cat" ? (
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#171715] text-white">
                <Check className="h-3 w-3" aria-hidden="true" />
              </span>
            ) : !proUnlocked ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EFECE6] px-2 py-0.5 text-[10px] font-semibold text-[#2F2C27]">
                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                <span>{localPreview?.pack === "mochi-cat" ? "Previewing" : "Pro"}</span>
              </span>
            ) : null}
          </div>
          {/* Mini silhouette preview of the 4 Mochi Cat buttons using crisp SVG cat ears */}
          <div className="flex flex-wrap gap-1.5 pt-1" aria-hidden="true">
            {STALL_PRO_PACK_LABELS.map((label, idx) => (
              <span
                key={label}
                className={`relative inline-flex h-7 items-center rounded-full border px-2.5 text-[10px] font-semibold ${
                  idx === 0
                    ? "border-[#D88FA6] bg-[#FAD7E3] text-[#4C2434]"
                    : "border-[#DEC5CE] bg-white text-[#4C2434]"
                } ${!proUnlocked ? "opacity-80" : ""}`}
              >
                <svg
                  viewBox="0 0 24 8"
                  className="pointer-events-none absolute -top-[5px] left-2 h-[6px] w-[18px]"
                  fill={idx === 0 ? "#FAD7E3" : "#FFFFFF"}
                  stroke={idx === 0 ? "#D88FA6" : "#DEC5CE"}
                  strokeWidth="1.5"
                >
                  <path d="M1 8 L4 1 L8 8 M16 8 L20 1 L23 8" />
                </svg>
                {label}
              </span>
            ))}
          </div>
        </button>
      </div>
    </div>
  );
}
