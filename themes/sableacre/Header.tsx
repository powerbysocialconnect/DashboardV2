"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, Search, ShoppingBag, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { STOREFRONT_LOGO_HEADER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { STORE_NAME_FIT_BOX, storeNameFit } from "@/components/themes/shared/storeNameFit";
import { WishlistLink } from "@/components/themes/shared/Wishlist";

/** Sable Acre header: page links left, serif wordmark centre, text actions right. */
export default function SableAcreHeader() {
  const router = useRouter();
  const { store, headerPages, sections, cartDrawerConfig, isSiteMode: ctxSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const { openCart, openSidebar, openSearch } = useUI();
  const { items } = useCart();

  const totalCount = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const headerSection = sections?.find((s: any) => s.type === "header") || {};
  const account = useShopperAccount(headerSection);
  const isSticky = headerSection.sticky === true;
  const iconStyle = headerSection.iconStyle === "icons" ? "icons" : "text";
  const storeName = store?.name || headerSection.logoText || "";
  const nameFit = store?.logo_url ? null : storeNameFit(storeName, { phone: "20px", desktop: "2.1rem", letter: [0.57, 0.59] });
  const isSiteMode = ctxSiteMode ?? isSiteModeStore(store);

  const handleCartClick = () => {
    if (cartDrawerConfig?.cartType === "page") {
      router.push(getStoreLink("/cart"));
    } else {
      openCart();
    }
  };

  const actionClass =
    "inline-flex min-h-11 items-center whitespace-nowrap px-2 text-[15px] text-[var(--pc-text)] hover:opacity-60 transition-opacity";
  const iconClass =
    "relative inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] hover:opacity-60 transition-opacity";

  return (
    <header
      className={cn(
        "z-40 border-b border-[var(--pc-border)] bg-[var(--pc-bg)] [container-type:inline-size]",
        isSticky ? "sticky top-0" : "relative"
      )}
    >
      <div className="mx-auto grid h-16 max-w-[1600px] grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-2 md:grid-cols-[1fr_auto_1fr] px-4 md:h-[4.5rem] md:px-8 lg:px-12">
        <div className="flex min-w-0 items-center gap-2 lg:gap-5">
          <button
            type="button"
            onClick={openSidebar}
            aria-label={t.menu}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <nav className="hidden min-w-0 items-center gap-6 md:flex">
            {headerPages.slice(0, 4).map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                allowDropdown
                className="inline-flex min-h-11 min-w-0 items-center truncate text-[15px] text-[var(--pc-text)] hover:opacity-60 transition-opacity"
              />
            ))}
          </nav>
        </div>

        <Link
          href={getStoreLink("/")}
          className={cn("flex min-w-0 items-center justify-center max-w-[66vw] md:max-w-[40vw]", nameFit && STORE_NAME_FIT_BOX)}
        >
          {store?.logo_url ? (
            <img src={store.logo_url} alt={storeName} className={cn(STOREFRONT_LOGO_HEADER_CLASSES, "min-w-0 max-w-[min(100%,360px,66vw)]")} />
          ) : (
            <span title={storeName} data-long={(!nameFit && storeName.length > 18) || undefined} className={cn("pc-heading pc-store-name text-xl md:text-[2.1rem] text-[var(--pc-text)]", nameFit?.className)} style={nameFit?.style}>
              {storeName}
            </span>
          )}
        </Link>

        <div className="flex items-center justify-end gap-1 md:gap-3">
          {!isSiteMode &&
            (iconStyle === "text" ? (
              <>
                <button type="button" onClick={openSearch} aria-label={t.searchProducts} className={actionClass}>
                  <Search className="h-5 w-5 md:hidden" aria-hidden />
                  <span className="hidden md:inline">{t.search}</span>
                </button>
                <WishlistLink display="text" className="hidden md:inline-flex" />
                <WishlistLink display="icon" className="md:hidden" />
                {account && (
                  <a href={account.href} aria-label={account.label} className={cn(actionClass, "hidden md:inline-flex")}>
                    <UserRound className="h-5 w-5 lg:hidden" aria-hidden />
                    <span className="hidden lg:inline">{account.label}</span>
                  </a>
                )}
                <button type="button" onClick={handleCartClick} aria-label={t.shoppingCart} className={cn(actionClass, "relative px-1.5 md:px-2")}>
                  <ShoppingBag className="h-5 w-5 md:hidden" aria-hidden />
                  {totalCount > 0 && (
                    <span className="absolute right-0 top-1 flex h-[18px] min-w-[18px] items-center justify-center bg-[var(--pc-accent)] px-1 text-[10px] font-bold text-[var(--pc-accent-text)] md:hidden">
                      {totalCount}
                    </span>
                  )}
                  <span className="hidden md:inline">
                    {t.bag} ({totalCount})
                  </span>
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={openSearch} aria-label={t.searchProducts} className={iconClass}>
                  <Search className="h-5 w-5" />
                </button>
                <WishlistLink display="icon" />
                {account && (
                  <a href={account.href} aria-label={account.label} title={account.label} className={cn(iconClass, "hidden md:inline-flex")}>
                    <UserRound className="h-5 w-5" aria-hidden />
                  </a>
                )}
                <button type="button" onClick={handleCartClick} aria-label={t.shoppingCart} className={iconClass}>
                  <ShoppingBag className="h-5 w-5" />
                  {totalCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center bg-[var(--pc-accent)] px-1 text-[10px] font-bold text-[var(--pc-accent-text)]">
                      {totalCount}
                    </span>
                  )}
                </button>
              </>
            ))}
        </div>
      </div>
    </header>
  );
}
