"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { editable } from "@/components/themes/shop-kit/shared";

/** The outlined or light button with its arrow; nothing without words and a link. */
export function ArrowLink({ href, label, field, className }: { href: string; label: string; field: string; className?: string }) {
  const { isPreview } = useStorefront();
  if (!href || !label) return null;
  return (
    <Link href={href} className={className ? `lc-btn ${className}` : "lc-btn"}>
      <span {...editable(isPreview, field)}>{label}</span>
      <ArrowUpRight aria-hidden="true" />
    </Link>
  );
}
