"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { Mark } from "./parts";
import { usePainter } from "./usePainter";

export default function CtaBand() {
  const { content, link } = usePainter();
  const s = content.cta ?? {};
  if (s.enabled === false) return null;

  const btn = buttonColourProps(s, "buttonLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const href = link(String(s.buttonUrl || "/contact"));

  return (
    <Mark id="cta">
      <section className="ao-band-soft ao-cta-band">
        <div className="ao-wrap ao-cta-row">
          {s.title ? <h2 className="ao-display ao-h2">{s.title}</h2> : null}
          {s.buttonLabel && href ? (
            <Link className={`ao-pill ao-pill--dark ${btn.className}`.trim()} style={btn.style} href={href}>
              <span>{s.buttonLabel}</span>
              <ArrowRight size={16} aria-hidden />
            </Link>
          ) : null}
        </div>
      </section>
    </Mark>
  );
}
