"use client";

import React from "react";
import Link from "next/link";
import { Menu, Search, ShoppingBag, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { STOREFRONT_LOGO_HEADER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { STORE_NAME_FIT_BOX, storeNameFit } from "@/components/themes/shared/storeNameFit";

export default function NorthformHeader() {
  const { store, headerPages, footerPages, sections } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const { openCart, openSidebar, openSearch } = useUI();
  const { items } = useCart();

  // Owners always need a way to reach their pages: use the header pages, else the footer pages.
  const navPages = (headerPages?.length ? headerPages : footerPages ?? []).slice(0, 5);
  const totalCount = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const headerSection = sections?.find((s: any) => s.type === "header") || {};
  const account = useShopperAccount(headerSection);
  const isSticky = headerSection.sticky !== false;
  const storeName = store?.name || headerSection.logoText || "";
  const nameFit = store?.logo_url ? null : storeNameFit(storeName, { phone: "16px", desktop: "18px", letter: [0.76, 0.88] });

  return (
    <header
      className={cn(
        "z-40 border-b border-[var(--pc-border)] bg-[var(--pc-bg)]",
        isSticky ? "sticky top-0" : "relative"
      )}
    >
      <div className="max-w-[1440px] mx-auto h-16 md:h-[72px] px-4 md:px-10 grid grid-cols-[2.25rem_minmax(0,1fr)_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-2 md:gap-4">
        <div className="flex items-center gap-6 min-w-0">
          <button
            type="button"
            onClick={openSidebar}
            aria-label={t.menu}
            className="md:hidden p-2 -ml-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity"
          >
            <Menu className="w-5 h-5 stroke-[1.5]" />
          </button>

          <nav className="hidden md:flex items-center gap-6 min-w-0" aria-label={t.menu}>
            {navPages.map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                allowDropdown
                className="text-[11px] uppercase tracking-[0.12em] text-[var(--pc-text)] hover:opacity-60 transition-opacity whitespace-nowrap"
              />
            ))}
            {navPages.length === 0 && (
              <Link
                href={getStoreLink("/collections/all")}
                className="text-[11px] uppercase tracking-[0.12em] text-[var(--pc-text)] hover:opacity-60 transition-opacity whitespace-nowrap"
              >
                Shop all
              </Link>
            )}
          </nav>
        </div>

        <Link
          href={getStoreLink("/")}
          className={cn("min-w-0 flex items-center justify-center md:max-w-[40vw]", nameFit && STORE_NAME_FIT_BOX)}
        >
          {store?.logo_url ? (
            <img src={store.logo_url} alt={storeName} className={cn(STOREFRONT_LOGO_HEADER_CLASSES, "min-w-0 max-w-full")} />
          ) : (
            <span title={storeName} className={cn("block min-w-0 max-w-full text-[13px] sm:text-base md:text-lg font-extrabold tracking-[0.08em] md:tracking-[0.16em] uppercase text-[var(--pc-text)] leading-tight break-words text-center", nameFit && "pc-store-name tracking-[0.04em]", nameFit?.className)} style={nameFit?.style}>
              {storeName}
            </span>
          )}
        </Link>

        <div className="nf-actions flex items-center justify-end gap-2 md:gap-4">
          <button
            type="button"
            onClick={openSearch}
            aria-label={t.searchProducts}
            className="p-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity"
          >
            <Search className="w-[18px] h-[18px] stroke-[1.5]" />
          </button>

          <WishlistLink className="nf-wishlist" />

          {account && (
            <a href={account.href} aria-label={account.label} title={account.label} className="hidden md:inline-flex p-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity">
              <UserRound className="w-[18px] h-[18px] stroke-[1.5]" aria-hidden />
            </a>
          )}

          <button
            type="button"
            onClick={openCart}
            aria-label={t.shoppingCart}
            className="inline-flex items-center gap-2 p-2 -mr-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity"
          >
            <ShoppingBag className="w-[18px] h-[18px] stroke-[1.5]" />
            <span className="min-w-[19px] h-[19px] px-1 rounded-full bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[10px] font-bold flex items-center justify-center tabular-nums">
              {totalCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
