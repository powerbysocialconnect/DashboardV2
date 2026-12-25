"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { SocialLinks } from "./SocialLinks";
import { listSocialLinks } from "@/lib/social/links";
import { cn } from "@/lib/utils";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { resolveNavPageLink, type NavPage } from "@/lib/menus/navPageHelpers";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink, useUIStrings } from "./ThemeFrame";
import { useShopperAccount } from "./useShopperAccount";

export type { NavPage };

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
  // Only themes whose header settings offer an account icon list it here.
  const offersAccount = ctx?.themeDef?.editableSections?.some(
    (s) => s.type === "header" && s.fields.some((f) => f.key === "showAccount")
  );
  const account = useShopperAccount(
    offersAccount ? ctx?.sections?.find((s) => s.type === "header") ?? {} : { showAccount: false }
  );
  const isSiteMode = ctx?.isSiteMode ?? isSiteModeStore(ctx?.store);

  const navLinks: Array<{
    key: string;
    name: string;
    href: string;
    external?: boolean;
    openInNewTab?: boolean;
    children?: Array<{ key: string; name: string; href: string; external?: boolean; openInNewTab?: boolean }>;
  }> = [
    { key: "home", name: t.home, href: getStoreLink("/") },
    ...(!isSiteMode ? [{ key: "shop-all", name: t.shopAll, href: getStoreLink("/collections/all") }] : []),
    ...headerPages.map((p, idx) => {
      const resolved = resolveNavPageLink(p, getStoreLink);
      return {
        key: p.id || `${p.slug}-${idx}`,
        name: p.title,
        href: resolved.href,
        external: resolved.external,
        openInNewTab: resolved.openInNewTab,
        children: p.children?.map((c, cIdx) => {
          const childRes = resolveNavPageLink(c, getStoreLink);
          return {
            key: c.id || `${c.slug}-${cIdx}`,
            name: c.title,
            href: childRes.href,
            external: childRes.external,
            openInNewTab: childRes.openInNewTab,
          };
        }),
      };
    }),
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
          "fixed top-0 left-0 h-full w-full md:w-[400px] bg-[var(--pc-surface)] z-[90] transition-transform duration-500 ease-out",
          isSidebarOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        )}
        aria-hidden={!isSidebarOpen}
        inert={!isSidebarOpen}
      >
        <div className="flex flex-col h-full p-8 md:p-12">
          <div className="flex justify-between items-center mb-10 shrink-0">
            <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-[var(--pc-muted)]">
              {t.menu}
            </span>
            <button type="button" onClick={closeSidebar} aria-label="Close menu" className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center -mr-2 hover:opacity-40 transition-opacity">
              <X className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-10">
          <nav className="shrink-0 space-y-6">
            {navLinks.map((link) => (
              <div key={link.key}>
                {link.external || link.openInNewTab ? (
                  <a
                    href={link.href}
                    target={link.openInNewTab ? "_blank" : undefined}
                    rel={link.openInNewTab ? "noopener noreferrer" : undefined}
                    onClick={closeSidebar}
                    className="min-h-[44px] flex items-center text-2xl md:text-3xl font-bold tracking-tight uppercase hover:translate-x-2 transition-transform duration-300"
                  >
                    {link.name}
                  </a>
                ) : (
                  <Link
                    href={link.href}
                    onClick={closeSidebar}
                    className="min-h-[44px] flex items-center text-2xl md:text-3xl font-bold tracking-tight uppercase hover:translate-x-2 transition-transform duration-300"
                  >
                    {link.name}
                  </Link>
                )}
                {link.children && link.children.length > 0 && (
                  <div className="mt-2 ml-4 space-y-2 border-l border-[var(--pc-border)] pl-4">
                    {link.children.map((child) =>
                      child.external || child.openInNewTab ? (
                        <a
                          key={child.key}
                          href={child.href}
                          target={child.openInNewTab ? "_blank" : undefined}
                          rel={child.openInNewTab ? "noopener noreferrer" : undefined}
                          onClick={closeSidebar}
                          className="min-h-[36px] flex items-center text-base font-medium text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
                        >
                          {child.name}
                        </a>
                      ) : (
                        <Link
                          key={child.key}
                          href={child.href}
                          onClick={closeSidebar}
                          className="min-h-[36px] flex items-center text-base font-medium text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
                        >
                          {child.name}
                        </Link>
                      )
                    )}
                  </div>
                )}
              </div>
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
            {account && (
              <a
                href={account.href}
                onClick={closeSidebar}
                className="min-h-[44px] flex items-center text-2xl md:text-3xl font-bold tracking-tight uppercase text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              >
                {account.label}
              </a>
            )}
          </nav>

          <div className="mt-auto shrink-0 pt-8 border-t border-[var(--pc-border)] space-y-6">
            {listSocialLinks(socialLinks).length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[var(--pc-muted)]">
                  {t.social}
                </span>
                <SocialLinks links={socialLinks} className="flex flex-wrap gap-6 items-center" />
              </div>
            )}
            <div className="pt-4">
              <p className="text-[10px] text-[var(--pc-muted)] leading-relaxed uppercase tracking-widest">
                &copy; {new Date().getFullYear()} {storeName}
              </p>
            </div>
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
