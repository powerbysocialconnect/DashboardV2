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
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { STORE_NAME_FIT_BOX, storeNameFit } from "@/components/themes/shared/storeNameFit";

/**
 * Velune header — nav left, wordmark centred, text actions right.
 * Every label comes from the header section or the theme's UI strings.
 */
export default function VeluneHeader() {
  const router = useRouter();
  const { store, headerPages, sections, cartDrawerConfig, isSiteMode: ctxSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const { openCart, openSidebar, openSearch } = useUI();
  const { items } = useCart();

  const totalCount = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const headerSection = sections?.find((s: any) => s.type === "header") || {};
  const account = useShopperAccount(headerSection);
  const isSticky = headerSection.sticky !== false;
  const iconStyle = headerSection.iconStyle === "icons" ? "icons" : "text";
  const searchLabel = headerSection.searchLabel || t.search;
  const bagLabel = headerSection.bagLabel || t.shoppingCart;
  const storeName = store?.name || headerSection.logoText || "";
  const nameFit = store?.logo_url ? null : storeNameFit(storeName, { phone: "27px", desktop: "38px", letter: [0.56, 0.58] });
  const isSiteMode = ctxSiteMode ?? isSiteModeStore(store);

  const handleCartClick = () => {
    if (cartDrawerConfig?.cartType === "page") {
      router.push(getStoreLink("/cart"));
    } else {
      openCart();
    }
  };

  return (
    <header
      className={cn(
        "pc-theme-header z-40 border-b border-[var(--pc-border)] bg-[var(--pc-bg)]",
        isSticky ? "sticky top-0" : "relative"
      )}
    >
      <div className="grid min-h-[60px] grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center md:grid-cols-[1fr_auto_1fr] gap-2 px-4 py-1.5 md:min-h-[75px] md:px-8 md:py-0 lg:px-[54px]">
        <div className="flex min-w-0 items-center">
          <button
            type="button"
            onClick={openSidebar}
            aria-label={t.menu}
            className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center text-[var(--pc-text)] md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <nav className="hidden min-w-0 items-center gap-[22px] md:flex">
            {headerPages.slice(0, 4).map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                allowDropdown
                className="min-w-0 truncate text-[15px] text-[var(--pc-text)] transition-opacity hover:opacity-60"
              />
            ))}
          </nav>
        </div>

        <Link
          href={getStoreLink("/")}
          className={cn("flex min-h-11 min-w-0 items-center justify-center md:max-w-[40vw]", nameFit && STORE_NAME_FIT_BOX)}
        >
          {store?.logo_url ? (
            <img src={store.logo_url} alt={storeName} className={cn(STOREFRONT_LOGO_HEADER_CLASSES, "min-w-0 max-w-full")} />
          ) : (
            <span
              title={storeName}
              data-long={(!nameFit && storeName.length > 18) || undefined}
              className={cn("pc-wordmark pc-heading pc-store-name text-[var(--pc-text)]", nameFit ? nameFit.className : "max-md:line-clamp-2", account && "md:max-lg:!text-[1.7rem]")}
              style={nameFit?.style}
            >
              {storeName}
            </span>
          )}
        </Link>

        <div className="flex min-w-0 items-center justify-end gap-1 md:gap-[22px]">
          {!isSiteMode &&
            (iconStyle === "text" ? (
              <>
                <button
                  type="button"
                  onClick={openSearch}
                  className="hidden min-h-11 items-center text-[15px] text-[var(--pc-text)] transition-opacity hover:opacity-60 md:inline-flex"
                >
                  {searchLabel}
                </button>
                <button
                  type="button"
                  onClick={openSearch}
                  aria-label={searchLabel}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] transition-opacity hover:opacity-60 md:hidden"
                >
                  <Search className="h-5 w-5" aria-hidden />
                </button>
                <WishlistLink display="text" className="hidden lg:inline-flex" />
                <WishlistLink display="icon" className="lg:hidden" />
                {account && (
                  <a href={account.href} aria-label={account.label} className="hidden min-h-11 items-center whitespace-nowrap text-[15px] text-[var(--pc-text)] transition-opacity hover:opacity-60 md:inline-flex">
                    <UserRound className="h-5 w-5 lg:hidden" aria-hidden />
                    <span className="hidden lg:inline">{account.label}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCartClick}
                  aria-label={t.shoppingCart}
                  className="relative inline-flex h-11 w-11 items-center justify-center whitespace-nowrap text-[15px] text-[var(--pc-text)] transition-opacity hover:opacity-60 md:h-auto md:w-auto"
                >
                  <ShoppingBag className="h-5 w-5 md:hidden" aria-hidden />
                  {totalCount > 0 && (
                    <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--pc-accent)] px-1 text-[10px] font-bold text-[var(--pc-accent-text)] md:hidden">
                      {totalCount}
                    </span>
                  )}
                  <span className="hidden md:inline">
                    {bagLabel} ({totalCount})
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openSearch}
                  aria-label={searchLabel}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] transition-opacity hover:opacity-60"
                >
                  <Search className="h-5 w-5" />
                </button>
                <WishlistLink display="icon" />
                {account && (
                  <a href={account.href} aria-label={account.label} title={account.label} className="hidden md:inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] transition-opacity hover:opacity-60">
                    <UserRound className="h-5 w-5" aria-hidden />
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCartClick}
                  aria-label={bagLabel}
                  className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] transition-opacity hover:opacity-60"
                >
                  <ShoppingBag className="h-5 w-5" />
                  {totalCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--pc-accent)] px-1 text-[10px] font-bold text-[var(--pc-accent-text)]">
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
