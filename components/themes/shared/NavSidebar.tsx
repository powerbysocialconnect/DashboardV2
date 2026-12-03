"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Music, X } from "lucide-react";
import { Facebook, Instagram, Youtube } from "@/components/ui/social-icons";
import { cn } from "@/lib/utils";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useUIStrings } from "./ThemeFrame";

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

  const getStoreLink = (path: string) => {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    // pc-allow: legacy GlowingLayout prop support until Phase 6
    return subdomain ? `/store/${subdomain}${cleanPath}` : cleanPath;
  };

  const navLinks = [
    { name: t.home, href: getStoreLink("/") },
    { name: t.shopAll, href: getStoreLink("/collections/all") },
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
            <button onClick={closeSidebar} className="p-2 -mr-2 hover:opacity-40 transition-opacity">
              <X className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
            </button>
          </div>

          <nav className="flex-1 space-y-8">
            {navLinks.map((link) => (
              <Link
                key={link.name}
                href={link.href}
                onClick={closeSidebar}
                className="block text-2xl md:text-3xl font-bold tracking-tight uppercase hover:translate-x-2 transition-transform duration-300"
              >
                {link.name}
              </Link>
            ))}
            <button
              onClick={() => {
                closeSidebar();
                toggleSearch();
              }}
              className="text-2xl md:text-3xl font-bold tracking-tight uppercase text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors text-left"
            >
              {t.search}
            </button>
          </nav>

          <div className="pt-12 border-t border-[var(--pc-border)] space-y-6">
            <div className="space-y-2">
              <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[var(--pc-muted)]">
                {t.social}
              </span>
              <div className="flex gap-6 items-center">
                {Object.entries(socialLinks || {}).map(([platform, url]) => {
                  if (!url) return null;

                  let IconContent: React.ReactNode = null;
                  if (platform === "instagram") IconContent = <Instagram className="w-5 h-5" />;
                  if (platform === "facebook") IconContent = <Facebook className="w-5 h-5" />;
                  if (platform === "youtube") IconContent = <Youtube className="w-5 h-5" />;
                  if (platform === "tiktok") IconContent = <Music className="w-5 h-5" />;
                  if (platform === "twitter" || platform === "x") {
                    IconContent = (
                      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
                        <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932 6.064-6.932zm-1.294 19.486h2.039L6.482 3.239h-2.19l13.315 17.4z" />
                      </svg>
                    );
                  }

                  return (
                    <a
                      key={platform}
                      href={url as string}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--pc-text)] hover:opacity-50 transition-opacity"
                    >
                      {IconContent}
                    </a>
                  );
                })}
              </div>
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
