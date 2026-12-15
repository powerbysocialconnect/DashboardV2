"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { AlertTriangle, Check, ChevronDown, Palette } from "lucide-react";
import type { ResolvedTokens } from "@/components/themes/shared/tokens";
import { ui } from "@/components/dashboard/dashboard-shell";
import {
  FONT_PAIRINGS,
  TEXT_SWATCHES,
  cleanTextStyle,
  contrastRatio,
  pairingFontsHref,
  type FontPairing,
  type SwatchId,
  type TextStyle,
} from "@/lib/pages/style/textStyle";
import type { Part } from "../parts/shared";

const PICKED = "!border-[#141312] ring-1 ring-[#141312]";

/** One stylesheet with every pairing, so the font cards show the real letters. */
const ALL_FONTS_HREF = (() => {
  const urls = FONT_PAIRINGS.map((p) => pairingFontsHref(p).replace("https://fonts.googleapis.com/css2?", "").replace("&display=swap", ""));
  return `https://fonts.googleapis.com/css2?${urls.join("&")}&display=swap`;
})();

function fontStack(f: FontPairing["heading"]) {
  return `'${f.family}', ${f.fallback}`;
}

/**
 * "Text fonts and colours" for one part. Stores names only (part.text_style); the store
 * turns them into the theme's own colours. Shown folded, so the main fields stay first.
 */
export function TextStyleFields({
  part,
  onChange,
  tokens,
  coloursAllowed,
}: {
  part: Part;
  onChange: (p: Part) => void;
  tokens: ResolvedTokens | null;
  /** False for parts that sit on their own background (button banner): fonts only. */
  coloursAllowed: boolean;
}) {
  const ts: TextStyle = cleanTextStyle(part.text_style) ?? {};
  const set = (patch: Partial<TextStyle>) => {
    const next = cleanTextStyle({ ...ts, ...patch });
    const p = { ...part } as Part;
    if (next) p.text_style = next;
    else delete p.text_style;
    onChange(p);
  };
  const isSet = Boolean(ts.fonts || ts.heading || ts.body);
  const pid = part.id;

  return (
    <details className="group mt-5 rounded-lg border border-[#E5E0DA]" open={isSet || undefined}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-[#6B625D]" aria-hidden="true" />
          Text fonts and colours
          {isSet && <span className="rounded-full bg-[#F0EDE9] px-2 py-0.5 text-xs font-medium text-[#4A433F]">Changed</span>}
        </span>
        <ChevronDown className="h-4 w-4 text-[#6B625D] transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-6 border-t border-[#E5E0DA] px-4 py-4">
        <link rel="stylesheet" href={ALL_FONTS_HREF} precedence="default" />
        <fieldset>
          <legend className={ui.label}>Fonts</legend>
          <p className="-mt-1 mb-3 text-sm text-[#6B625D]">A title font and a text font that look good together. All are free to use.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            <FontCard id={`${pid}-f-theme`} picked={!ts.fonts} onPick={() => set({ fonts: undefined })} name="Your theme" hint="The fonts your theme uses" />
            {FONT_PAIRINGS.map((p) => (
              <FontCard
                key={p.id}
                id={`${pid}-f-${p.id}`}
                picked={ts.fonts === p.id}
                onPick={() => set({ fonts: p.id })}
                name={p.name}
                hint={p.hint}
                headingFont={fontStack(p.heading)}
                bodyFont={fontStack(p.body)}
              />
            ))}
          </div>
        </fieldset>

        {coloursAllowed ? (
          <>
            <SwatchRow legend="Title colour" value={ts.heading} tokens={tokens} minRatio={3} onPick={(v) => set({ heading: v })} />
            <SwatchRow legend="Text colour" value={ts.body} tokens={tokens} minRatio={4.5} onPick={(v) => set({ body: v })} />
          </>
        ) : (
          <p className="text-sm text-[#6B625D]">This part sits on your brand colour, so its text colour is set for you to stay readable.</p>
        )}
      </div>
    </details>
  );
}

function FontCard({
  id,
  picked,
  onPick,
  name,
  hint,
  headingFont,
  bodyFont,
}: {
  id: string;
  picked: boolean;
  onPick: () => void;
  name: string;
  hint: string;
  headingFont?: string;
  bodyFont?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      className={`relative flex min-h-[92px] flex-col items-start rounded-lg border border-[#E5E0DA] bg-white p-3 text-left transition-colors hover:border-[#B8AFA8] ${picked ? PICKED : ""}`}
    >
      {picked && <Check className="absolute right-2 top-2 h-4 w-4 text-[#141312]" aria-hidden="true" />}
      <span className="text-[22px] leading-none text-[#141312]" style={headingFont ? { fontFamily: headingFont } : undefined}>
        Aa
      </span>
      <span className="mt-2 text-sm font-semibold text-[#141312]" style={bodyFont ? { fontFamily: bodyFont } : undefined}>
        {name}
      </span>
      <span className="mt-0.5 text-xs leading-snug text-[#6B625D]">{hint}</span>
    </button>
  );
}

function SwatchRow({
  legend,
  value,
  tokens,
  minRatio,
  onPick,
}: {
  legend: string;
  value: SwatchId | undefined;
  tokens: ResolvedTokens | null;
  minRatio: number;
  onPick: (v: SwatchId | undefined) => void;
}) {
  const w = useSiteWords();
  const chosen = TEXT_SWATCHES.find((s) => s.id === value);
  const hex = chosen && tokens ? (tokens[chosen.token] as string) : null;
  const ratio = hex && tokens ? contrastRatio(hex, tokens.background) : null;
  const weak = ratio !== null && ratio < minRatio;
  return (
    <fieldset>
      <legend className={ui.label}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!value} onClick={() => onPick(undefined)} className={`${ui.button} min-h-10 ${!value ? PICKED : ""}`}>
          Theme default
        </button>
        {TEXT_SWATCHES.map((s) => {
          const c = tokens ? (tokens[s.token] as string) : null;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={value === s.id}
              onClick={() => onPick(s.id)}
              className={`${ui.button} min-h-10 ${value === s.id ? PICKED : ""}`}
            >
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                style={{ background: c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : "transparent" }}
              />
              {s.name}
            </button>
          );
        })}
      </div>
      {weak && (
        <p role="status" className="mt-2 flex items-start gap-2 text-sm text-[#8A4B00]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          This colour is hard to read on your {w.site}&apos;s background. Pick another one so everyone can read it.
        </p>
      )}
    </fieldset>
  );
}
