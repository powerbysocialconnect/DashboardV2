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
import RosethimbleStyles from "./RosethimbleStyles";

export default function RosethimbleHeader() {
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
  const iconStyle = headerSection.iconStyle === "text" ? "text" : "icons";
  const storeName = store?.name || headerSection.logoText || "";
  const nameFit = store?.logo_url ? null : storeNameFit(storeName, { phone: "clamp(15px, 4.1vw, 20px)", desktop: "clamp(23px, 3vw, 35px)", letter: [0.73, 0.73] });
  const isSiteMode = ctxSiteMode ?? isSiteModeStore(store);

  const handleCartClick = () => {
    if (cartDrawerConfig?.cartType === "page") {
      router.push(getStoreLink("/cart"));
    } else {
      openCart();
    }
  };

  return (
    <>
    <RosethimbleStyles />
    <header
      className={cn(
        "z-40 border-b border-[var(--pc-border)] bg-[var(--pc-bg)] [container-type:inline-size]",
        isSticky ? "sticky top-0" : "relative"
      )}
    >
      <div className="max-w-[1600px] mx-auto h-16 md:h-20 px-4 md:px-8 lg:px-12 flex items-center justify-between gap-2 md:gap-4">
        <div className="flex min-w-0 flex-none items-center gap-2 md:flex-1 lg:gap-4">
          <button
            type="button"
            onClick={openSidebar}
            aria-label={t.menu}
            className={`inline-flex ${headerPages.length > 4 ? "" : "md:hidden"} h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] hover:opacity-60 transition-opacity`}
          >
            <Menu className="w-5 h-5" />
          </button>
          <nav className="hidden min-w-0 items-center gap-2 md:flex lg:gap-4">
            {headerPages.slice(0, 4).map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                allowDropdown
                className="min-w-0 truncate text-xs uppercase tracking-[0.18em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              />
            ))}
          </nav>
        </div>

        <Link href={getStoreLink("/")} className={cn("flex min-w-0 flex-1 items-center justify-center md:flex-none md:shrink max-w-[min(60vw,640px,calc(100cqw_-_232px))] ", account ? "md:max-w-[min(40vw,640px,calc(100cqw_-_424px))]" : "md:max-w-[min(40vw,640px,calc(100cqw_-_304px))]", nameFit && STORE_NAME_FIT_BOX)}>
          {store?.logo_url ? (
            <img src={store.logo_url} alt={storeName} className={cn(STOREFRONT_LOGO_HEADER_CLASSES, "min-w-0 max-w-[min(100%,360px,60vw)]")} />
          ) : (
            <span title={storeName} data-long={(!nameFit && storeName.length > 18) || undefined} className={cn("pc-heading pc-store-name text-base sm:text-lg md:text-2xl tracking-[0.12em] md:tracking-[0.18em] uppercase text-[var(--pc-text)]", nameFit?.className)} style={nameFit?.style}>
              {storeName}
            </span>
          )}
        </Link>

        <div className="flex shrink-0 flex-none items-center justify-end gap-1 whitespace-nowrap md:flex-1 md:gap-4">
          {!isSiteMode && (
            iconStyle === "text" ? (
              <>
                <button
                  type="button"
                  onClick={openSearch}
                  aria-label={t.searchProducts}
                  className="hidden md:inline-flex min-h-[44px] items-center whitespace-nowrap px-2 text-xs uppercase tracking-[0.18em] text-[var(--pc-text)] hover:opacity-60 transition-opacity"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={openSearch}
                  aria-label={t.searchProducts}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] hover:opacity-60 transition-opacity md:hidden"
                >
                  <Search className="w-5 h-5" />
                </button>
                <WishlistLink display="text" className="hidden md:inline-flex" />
                <WishlistLink display="icon" className="md:hidden" />
                {account && (
                  <a href={account.href} aria-label={account.label} className="hidden md:inline-flex min-h-[44px] items-center whitespace-nowrap px-2 text-xs uppercase tracking-[0.18em] md:!text-[15px] text-[var(--pc-text)] hover:opacity-60 transition-opacity">
                    <UserRound className="h-5 w-5 lg:hidden" aria-hidden />
                    <span className="hidden lg:inline">{account.label}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCartClick}
                  aria-label={t.shoppingCart}
                  className="relative inline-flex h-11 w-11 shrink-0 justify-center min-h-[44px] items-center whitespace-nowrap text-xs uppercase tracking-[0.18em] text-[var(--pc-text)] hover:opacity-60 transition-opacity md:h-auto md:w-auto md:px-2"
                >
                  <ShoppingBag className="h-5 w-5 md:hidden" aria-hidden />
                  {totalCount > 0 && (
                    <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--pc-accent)] px-1 text-[10px] font-bold tracking-normal text-[var(--pc-accent-text)] md:hidden">
                      {totalCount}
                    </span>
                  )}
                  <span className="hidden md:inline">
                    Bag ({totalCount})
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openSearch}
                  aria-label={t.searchProducts}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] hover:opacity-60 transition-opacity"
                >
                  <Search className="w-5 h-5" />
                </button>
                <WishlistLink display="icon" />
                {account && (
                  <a href={account.href} aria-label={account.label} title={account.label} className="hidden md:inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] hover:opacity-60 transition-opacity">
                    <UserRound className="h-5 w-5" aria-hidden />
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCartClick}
                  aria-label={t.shoppingCart}
                  className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center text-[var(--pc-text)] hover:opacity-60 transition-opacity"
                >
                  <ShoppingBag className="w-5 h-5" />
                  {totalCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[10px] font-bold flex items-center justify-center">
                      {totalCount}
                    </span>
                  )}
                </button>
              </>
            )
          )}
        </div>
      </div>
    </header>
    </>
  );
}
