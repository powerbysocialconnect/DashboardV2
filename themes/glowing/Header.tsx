"use client";

import React from "react";
import Link from "next/link";
import { Menu, Search, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";
import { STOREFRONT_LOGO_HEADER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";

export default function GlowingHeader() {
  const { store, headerPages, sections } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const { openCart, openSidebar, openSearch } = useUI();
  const { items } = useCart();

  const totalCount = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const headerSection = sections?.find((s: any) => s.type === "header") || {};
  const isSticky = headerSection.sticky !== false;
  const storeName = headerSection.logoText || store?.name || "";

  return (
    <header
      className={cn(
        "z-40 border-b border-[var(--pc-border)] bg-[color-mix(in_srgb,var(--pc-bg)_95%,transparent)] backdrop-blur-md",
        isSticky ? "sticky top-0" : "relative"
      )}
    >
      <div className="max-w-7xl mx-auto h-16 md:h-20 px-4 md:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={openSidebar}
            aria-label={t.menu}
            className="p-2 -ml-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity"
          >
            <Menu className="w-5 h-5" />
          </button>
          <nav className="hidden md:flex items-center gap-6">
            {headerPages.slice(0, 4).map((page) => (
              <Link
                key={page.slug}
                href={getStoreLink(`/${page.slug}`)}
                className="text-xs uppercase tracking-[0.18em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              >
                {page.title}
              </Link>
            ))}
          </nav>
        </div>

        <Link href={getStoreLink("/")} className="min-w-0 flex items-center justify-center">
          {store?.logo_url ? (
            <img src={store.logo_url} alt={storeName} className={STOREFRONT_LOGO_HEADER_CLASSES} />
          ) : (
            <span className="pc-heading text-lg md:text-2xl tracking-[0.18em] uppercase text-[var(--pc-text)] truncate">
              {storeName}
            </span>
          )}
        </Link>

        <div className="flex items-center gap-2 md:gap-4">
          <button
            type="button"
            onClick={openSearch}
            aria-label={t.searchProducts}
            className="p-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={openCart}
            aria-label={t.shoppingCart}
            className="relative p-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity"
          >
            <ShoppingBag className="w-5 h-5" />
            {totalCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[10px] font-bold flex items-center justify-center">
                {totalCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
