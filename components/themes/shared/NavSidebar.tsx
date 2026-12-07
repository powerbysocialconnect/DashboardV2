"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { SocialLinks } from "./SocialLinks";
import { cn } from "@/lib/utils";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink, useUIStrings } from "./ThemeFrame";

export interface NavPage {
  title: string;
  slug: string;
}

export interface NavSidebarProps {
  storeName?: string;
  headerPages?: NavPage[];
  subdomain?: string;
  socialLinks?: Record<string, string>;
}

export function NavSidebar(props: NavSidebarProps = {}) {
  const ctx = useStorefrontOptional();
  const storeName = props.storeName ?? ctx?.store?.name ?? "";
  const headerPages = props.headerPages ?? ctx?.headerPages ?? [];
  const subdomain = props.subdomain ?? ctx?.subdomain ?? "";
  const socialLinks = props.socialLinks ?? ctx?.store?.social_links ?? {};
  const t = useUIStrings();

  const { isSidebarOpen, closeSidebar, toggleSearch } = useUI();

  useEffect(() => {
    if (isSidebarOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isSidebarOpen]);

  const getStoreLink = useStoreLink();
  const isSiteMode = ctx?.isSiteMode ?? isSiteModeStore(ctx?.store);

  const navLinks = [
    { name: t.home, href: getStoreLink("/") },
    ...(!isSiteMode ? [{ name: t.shopAll, href: getStoreLink("/collections/all") }] : []),
    ...headerPages.map((p) => ({ name: p.title, href: getStoreLink(`/${p.slug}`) })),
  ];

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 bg-[color-mix(in_srgb,var(--pc-text)_40%,transparent)] backdrop-blur-[2px] z-[80] transition-opacity duration-500",
          isSidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={closeSidebar}
      />
      <aside
        className={cn(
          "fixed top-0 left-0 h-full w-full md:w-[400px] bg-[var(--pc-surface)] z-[90] shadow-2xl transition-transform duration-500 ease-out",
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex flex-col h-full p-8 md:p-12">
          <div className="flex justify-between items-center mb-16">
            <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-[var(--pc-muted)]">
              {t.menu}
            </span>
            <button type="button" onClick={closeSidebar} aria-label="Close menu" className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center -mr-2 hover:opacity-40 transition-opacity">
              <X className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
            </button>
          </div>

          <nav className="flex-1 space-y-6">
            {navLinks.map((link) => (
              <Link
                key={link.name}
                href={link.href}
                onClick={closeSidebar}
                className="min-h-[44px] flex items-center text-2xl md:text-3xl font-bold tracking-tight uppercase hover:translate-x-2 transition-transform duration-300"
              >
                {link.name}
              </Link>
            ))}
            {!isSiteMode && (
              <button
                type="button"
                onClick={() => {
                  closeSidebar();
                  toggleSearch();
                }}
                className="min-h-[44px] w-full flex items-center text-2xl md:text-3xl font-bold tracking-tight uppercase text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors text-left"
              >
                {t.search}
              </button>
            )}
          </nav>

          <div className="pt-12 border-t border-[var(--pc-border)] space-y-6">
            <div className="space-y-2">
              <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[var(--pc-muted)]">
                {t.social}
              </span>
              <SocialLinks links={socialLinks} className="flex flex-wrap gap-6 items-center" />
            </div>
            <div className="pt-4">
              <p className="text-[10px] text-[var(--pc-muted)] leading-relaxed uppercase tracking-widest">
                &copy; {new Date().getFullYear()} {storeName}
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

function useStorefrontOptional() {
  try {
    return useStorefront();
  } catch {
    return null;
  }
}
