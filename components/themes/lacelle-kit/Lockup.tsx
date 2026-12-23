"use client";

import React from "react";

type LockupVariant = "hero" | "feel" | "studio" | "letter";

/** Headline box width in lockup units; a longer line is scaled down so it still fits. */
const BOX_WIDTH: Record<LockupVariant, number> = { hero: 5.224, feel: 5.386, studio: 5.639, letter: 4.495 };

/** Rough width of a word in lockup units. Capitals are wider than small letters. */
function wordWidth(text: string, perLetter: number): number {
  return [...text].reduce((sum, ch) => sum + (/\p{Lu}/u.test(ch) ? perLetter * 1.4 : perLetter), 0);
}

function fitScale(variant: LockupVariant, line1: string, script: string, initial: string, caps: string): number {
  const first = wordWidth(line1, 0.45) + wordWidth(script, 0.42);
  const second = wordWidth(initial, 0.56) + (caps ? 0.2 + wordWidth(caps, 0.3) : 0);
  const room = BOX_WIDTH[variant] * 1.1;
  return Math.min(1, room / Math.max(first, second, 0.01));
}

/** Mixed serif and script headline. Words flow side by side, so any wording stays readable. */
export function Lockup({
  variant,
  line1,
  script,
  initial,
  caps,
  as = "h2",
}: {
  variant: LockupVariant;
  line1: string;
  script: string;
  initial: string;
  caps: string;
  as?: "h1" | "h2";
}) {
  const Tag = as;
  const [a, b, c, d] = [line1, script, initial, caps].map((word) => word.trim());
  const label = `${a} ${b} ${c}${d}`.replace(/\s+/g, " ").trim();
  if (!label) return null;
  const scale = fitScale(variant, a, b, c, d);
  return (
    <Tag
      className={`lc-lockup lc-lk-${variant}`}
      aria-label={label}
      style={scale < 1 ? ({ "--lk-fit": scale.toFixed(3) } as React.CSSProperties) : undefined}
    >
      {a || b ? (
        <span className="lc-lk-l1" aria-hidden="true">
          {a ? <span className="lc-lk-serif">{a}</span> : null}
          {b ? <span className="lc-lk-script">{b}</span> : null}
        </span>
      ) : null}
      {c || d ? (
        <span className="lc-lk-l2" aria-hidden="true">
          {c ? <span className="lc-lk-init">{c}</span> : null}
          {d ? <span className="lc-lk-caps">{d}</span> : null}
        </span>
      ) : null}
    </Tag>
  );
}
