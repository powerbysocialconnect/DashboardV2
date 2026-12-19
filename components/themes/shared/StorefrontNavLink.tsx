"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { resolveNavPageLink, type NavPage } from "@/lib/menus/navPageHelpers";
import { useStoreLink } from "./ThemeFrame";

export interface StorefrontNavLinkProps {
  page: NavPage;
  className?: string;
  allowDropdown?: boolean;
  onNavigate?: () => void;
}

/**
 * Shared storefront navigation link for all themes.
 * Handles page, category, product, and custom URLs, `openInNewTab`,
 * and one level of dropdown children in header navigation.
 */
export function StorefrontNavLink({
  page,
  className = "",
  allowDropdown = false,
  onNavigate,
}: StorefrontNavLinkProps) {
  const getStoreLink = useStoreLink();
  const [open, setOpen] = useState(false);
  const { href, external, openInNewTab } = resolveNavPageLink(page, getStoreLink);
  const hasChildren = allowDropdown && Array.isArray(page.children) && page.children.length > 0;

  const renderAnchor = (
    item: NavPage,
    linkClass: string,
    extra?: React.ReactNode
  ) => {
    const resolved = resolveNavPageLink(item, getStoreLink);
    if (resolved.external || resolved.openInNewTab || resolved.href.startsWith("#")) {
      return (
        <a
          href={resolved.href}
          target={resolved.openInNewTab ? "_blank" : undefined}
          rel={resolved.openInNewTab ? "noopener noreferrer" : undefined}
          className={linkClass}
          onClick={onNavigate}
        >
          {item.title}
          {extra}
        </a>
      );
    }
    return (
      <Link href={resolved.href} className={linkClass} onClick={onNavigate}>
        {item.title}
        {extra}
      </Link>
    );
  };

  if (!hasChildren) {
    return renderAnchor(page, className);
  }

  return (
    <div
      className="relative inline-flex items-center group"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      {renderAnchor(page, className)}
      <button
        type="button"
        aria-label={`Toggle ${page.title} submenu`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="ml-1 inline-flex items-center justify-center p-1 text-current opacity-70 hover:opacity-100 transition-opacity"
      >
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div
        className={`absolute left-0 top-full z-50 min-w-[190px] pt-2 transition-opacity ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none group-focus-within:opacity-100 group-focus-within:pointer-events-auto"
        }`}
      >
        <div className="rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-bg)] py-1.5 shadow-lg">
          {page.children!.map((child, idx) => (
            <div key={child.id || `${child.slug}-${idx}`}>
              {renderAnchor(
                child,
                "block px-4 py-2 text-xs font-medium tracking-normal normal-case text-[var(--pc-text)] hover:bg-[var(--pc-surface)] transition-colors whitespace-nowrap"
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
