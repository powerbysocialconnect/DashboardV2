"use client";

import React from "react";

export function Lockup({
  variant,
  line1,
  script,
  initial,
  caps,
  as = "h2",
}: {
  variant: "hero" | "feel" | "studio" | "letter";
  line1: string;
  script: string;
  initial: string;
  caps: string;
  as?: "h1" | "h2";
}) {
  const Tag = as;
  const label = `${line1} ${script} ${initial}${caps}`.replace(/\s+/g, " ").trim();
  return (
    <Tag className={`lc-lockup lc-lk-${variant}`} aria-label={label}>
      <span aria-hidden="true">
        <span className="lc-lk-serif">{line1}</span>
        <span className="lc-lk-script">{script}</span>
      </span>
      <span aria-hidden="true">
        <span className="lc-lk-init">{initial}</span>
        <span className="lc-lk-caps">{caps}</span>
      </span>
    </Tag>
  );
}
