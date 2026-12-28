"use client";

import { useState } from "react";

/** An item photo in the stall screens. A missing or broken photo shows the plain placeholder. */
export function OwnerThumb({ src, className = "" }: { src?: string | null; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const cls = `pc-owner-thumb${className ? ` ${className}` : ""}`;
  return src && broken !== src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={cls} src={src} alt="" loading="lazy" onError={() => setBroken(src)} />
  ) : (
    <span className={`${cls} is-empty`} aria-hidden="true" />
  );
}
