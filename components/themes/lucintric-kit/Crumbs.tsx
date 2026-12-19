"use client";

import React from "react";
import Link from "next/link";

/** The trail above a page; the last step has no link. */
export default function Crumbs({ trail }: { trail: Array<{ label: string; href?: string }> }) {
  const shown = trail.filter((step) => step.label);
  if (shown.length === 0) return null;
  return (
    <nav className="lc-crumbs" aria-label="Breadcrumb">
      <ol>
        {shown.map((step, i) => (
          <li key={`${step.label}-${i}`}>
            {step.href ? <Link href={step.href}>{step.label}</Link> : <span aria-current="page">{step.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
