"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { isSafeLinkUrl } from "@/lib/themes/linkValue";

const PATHS = {
  menu: <path d="M4 7h16M4 12h16M4 17h12" />,
  search: <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" /></>,
  bag: <path d="M5 7h14l1 14H4L5 7z M9 8V6a3 3 0 0 1 6 0v2" />,
  account: <><circle cx="12" cy="7" r="3.3" /><path d="M5 21v-2a7 7 0 0 1 14 0v2z" /></>,
  arrow: <path d="M4 12h15m-6-5 5 5-5 5" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  minus: <path d="M6 12h12" />,
  plus: <path d="M6 12h12m-6-6v12" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  instagram: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.4" cy="6.7" r=".8" /></>,
  youtube: <><rect x="3" y="5" width="18" height="14" rx="4" /><path d="m10 9 5 3-5 3z" /></>,
  tiktok: <path d="M14 4v11a4 4 0 1 1-4-4M14 4c.5 3 2.5 4.5 5 5" />,
  facebook: <path d="M14 21v-8h3l.5-3H14V8c0-1 .5-2 2-2h1.5V3.3C17 3.2 16 3 15 3c-2.7 0-4 1.7-4 4.3V10H8v3h3v8" />,
  link: <path d="M10 14 20 4m-7 0h7v7M19 14v6H4V5h6" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name as IconName] ?? PATHS.link}
    </svg>
  );
}

export function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

/** A saved section by id, so one page can read another part's settings. */
export function useSection(id: string): Record<string, any> {
  const { sections } = useStorefront();
  return (sections?.find((s: any) => s && (s.id === id || s.type === id)) as Record<string, any>) || {};
}

/** An owner's link: store paths are resolved, outside links open as typed, unsafe ones draw no link. */
export function OxLink({
  href,
  children,
  ...rest
}: { href: string; children: React.ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const getStoreLink = useStoreLink();
  const value = href.trim();
  if (!value || !isSafeLinkUrl(value)) {
    return <span className={rest.className}>{children}</span>;
  }
  if (value.startsWith("/") && !value.startsWith("//")) {
    return (
      <Link {...rest} href={getStoreLink(value)}>
        {children}
      </Link>
    );
  }
  const web = value.startsWith("http");
  return (
    <a {...rest} href={value} target={web ? "_blank" : undefined} rel={web ? "noopener noreferrer" : undefined}>
      {children}
    </a>
  );
}

export function field(isPreview: boolean | undefined, key: string) {
  return isPreview ? { "data-editor-field": key } : {};
}

/** Opens a part's settings when clicked in the editor preview. */
export function Mark({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  const { isPreview } = useStorefront();
  const section = useSection(id);
  return (
    <EditorSectionMarker sectionId={id} label={label} isPreview={isPreview} section={section}>
      {children}
    </EditorSectionMarker>
  );
}

export function rows<T = Record<string, any>>(value: unknown): T[] {
  return Array.isArray(value) ? (value.filter((row) => row && typeof row === "object") as T[]) : [];
}
