"use client";

import React from "react";
import Link from "next/link";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { buttonColourProps, type ButtonColourLook } from "@/lib/themes/buttonColours";

export interface LocalServiceSectionProps {
  data: Record<string, any>;
  isPreview?: boolean;
  sectionId?: string;
  label?: string;
  /** Resolves internal paths (respecting draft/hidden page gating). */
  link?: (path: string) => string;
  surface?: boolean;
  className?: string;
}

const LOOKS: Record<"main" | "second", ButtonColourLook> = {
  main: { bg: "var(--pc-accent)", fg: "var(--pc-accent-text)" },
  second: { bg: "var(--pc-text)", fg: "var(--pc-bg)" },
};

export function SectionMark({
  sectionId,
  label,
  isPreview,
  children,
}: {
  sectionId?: string;
  label?: string;
  isPreview?: boolean;
  children: React.ReactNode;
}) {
  if (!sectionId) return <>{children}</>;
  return (
    <EditorSectionMarker sectionId={sectionId} label={label} isPreview={isPreview}>
      {children}
    </EditorSectionMarker>
  );
}

export function telHref(phone: unknown): string {
  const raw = String(phone ?? "").trim();
  if (!raw) return "";
  if (/^tel:/i.test(raw)) return raw;
  const cleaned = raw.replace(/[^+\d]/g, "");
  return cleaned ? `tel:${cleaned}` : "";
}

export function resolveActionHref(rawUrl: unknown, link?: (path: string) => string): string {
  const raw = String(rawUrl ?? "").trim();
  if (!raw) return "";
  if (/^(https?:|mailto:|tel:|#)/i.test(raw)) return raw;
  return link ? link(raw) : raw;
}

export function ActionButton({
  href,
  label,
  data,
  labelKey,
  slot = "main",
  icon,
  className = "",
}: {
  href: string;
  label: string;
  data: Record<string, unknown>;
  labelKey: string;
  slot?: "main" | "second";
  icon?: React.ReactNode;
  className?: string;
}) {
  const text = String(label ?? "").trim();
  if (!href || !text) return null;
  const bc = buttonColourProps(data, labelKey, slot, LOOKS[slot]);
  const external = /^(https?:|mailto:|tel:)/i.test(href);
  const cls = `pc-ls-btn pc-ls-btn--${slot === "main" ? "main" : "dark"} ${bc.className} ${className}`.trim();
  if (external) {
    return (
      <a className={cls} style={bc.style} href={href}>
        {icon}
        <span>{text}</span>
      </a>
    );
  }
  return (
    <Link className={cls} style={bc.style} href={href}>
      {icon}
      <span>{text}</span>
    </Link>
  );
}
