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
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { STORE_NAME_FIT_BOX, storeNameFit } from "@/components/themes/shared/storeNameFit";

export default function CoreHeader() {
  const router = useRouter();
  const { store, headerPages, sections, cartDrawerConfig, isSiteMode: ctxSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const { toggleSidebar, toggleSearch, toggleCart } = useUI();
  const { itemCount } = useCart();

  const headerSection = sections?.find((s: any) => s.type === "header") || {};
  const account = useShopperAccount(headerSection);
  const isSticky = headerSection.sticky !== false;
  const iconStyle = headerSection.iconStyle === "text" ? "text" : "icons";
  const storeName = store?.name || headerSection.logoText || "";
  const nameFit = store?.logo_url ? null : storeNameFit(storeName, { phone: "16px", desktop: "24px", letter: [0.78, 1.06] });
  const logoUrl = store?.logo_url;
  const isSiteMode = ctxSiteMode ?? isSiteModeStore(store);

  const handleCartClick = () => {
    if (cartDrawerConfig?.cartType === "page") {
      router.push(getStoreLink("/cart"));
    } else {
      toggleCart();
    }
  };

  return (
    <header
      className={cn(
        "z-50 w-full bg-[var(--pc-bg)] border-b border-[var(--pc-border)] pc-body [container-type:inline-size]",
        isSticky ? "sticky top-0" : "relative"
      )}
    >
      <div className={cn("max-w-[1600px] mx-auto min-h-16 md:min-h-20 grid grid-cols-[minmax(0,1fr)_minmax(0,calc(100%_-_200px))_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 py-2 md:gap-4 md:px-8 lg:px-12", nameFit && "max-md:grid-cols-[2.75rem_minmax(0,1fr)_auto]")}>
        <div className="flex items-center gap-4 min-w-0">
          <button type="button" onClick={toggleSidebar} aria-label="Open menu" className="inline-flex min-h-[44px] min-w-[44px] h-11 w-11 shrink-0 items-center justify-center hover:opacity-40 transition-opacity">
            <Menu className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
          </button>
          {isSiteMode && headerPages.length > 0 && (
            <nav className="hidden md:flex items-center gap-4 min-w-0">
              {headerPages.slice(0, 4).map((page, idx) => (
                <StorefrontNavLink
                  key={page.id || `${page.slug}-${idx}`}
                  page={page}
                  allowDropdown
                  className="inline-flex min-h-[44px] items-center min-w-0 truncate text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
                />
              ))}
            </nav>
          )}
        </div>
        {/* Reserve room for two action buttons on each side so the wordmark stays centered. */}
        <div className={cn("flex min-w-0 justify-center items-center", account ? "md:max-w-[min(60vw,640px,calc(100cqw_-_424px))] lg:max-w-[min(60vw,640px,calc(100cqw_-_456px))]" : "md:max-w-[min(60vw,640px,calc(100cqw_-_304px))] lg:max-w-[min(60vw,640px,calc(100cqw_-_336px))]", nameFit && STORE_NAME_FIT_BOX)}>
          <Link
            href={getStoreLink("/")}
            className="flex min-h-[44px] min-w-0 max-w-full items-center justify-center transition-transform active:scale-95"
          >
            {logoUrl ? (
              <img src={logoUrl} alt={storeName} className={cn(STOREFRONT_LOGO_HEADER_CLASSES, "min-w-0 max-w-[min(100%,360px,60vw)]")} />
            ) : (
              <span
                title={storeName}
                data-long={(!nameFit && storeName.length > 18) || undefined}
                className={cn("pc-heading pc-store-name block text-base font-black uppercase tracking-[0.12em] sm:text-lg sm:tracking-[0.2em] md:text-2xl md:tracking-[0.3em]", nameFit && "tracking-[0.04em]", nameFit?.className)}
                style={{
                  ...nameFit?.style,
                  WebkitTextStroke: "1px var(--pc-text)",
                  WebkitTextFillColor: "transparent",
                  color: "transparent",
                }}
              >
                {storeName}
              </span>
            )}
          </Link>
        </div>
        <div className="flex shrink-0 justify-end items-center gap-1 md:gap-4">
          {!isSiteMode && (
            iconStyle === "text" ? (
              <>
                <button type="button" onClick={toggleSearch} aria-label="Search" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--pc-text)] hover:opacity-60 transition-opacity">
                  <Search className="h-5 w-5 md:hidden" /><span className="hidden md:inline">Search</span>
                </button>
                {account && (
                  <a href={account.href} aria-label={account.label} className="hidden md:inline-flex min-h-[44px] min-w-[44px] items-center justify-center whitespace-nowrap px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--pc-text)] hover:opacity-60 transition-opacity">
                    <UserRound className="h-5 w-5 lg:hidden" aria-hidden />
                    <span className="hidden lg:inline">{account.label}</span>
                  </a>
                )}
                <button type="button" onClick={handleCartClick} aria-label={`Bag, ${itemCount} ${itemCount === 1 ? "item" : "items"}`} className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--pc-text)] hover:opacity-60 transition-opacity">
                  <ShoppingBag className="h-5 w-5 md:hidden" /><span className="hidden md:inline">Bag ({itemCount})</span>
                  {itemCount > 0 && (
                    <span aria-hidden="true" className="absolute top-1 right-1 flex min-w-4 h-4 items-center justify-center rounded-full bg-[var(--pc-accent)] px-0.5 text-[9px] tracking-normal text-[var(--pc-accent-text)] md:hidden">
                      {itemCount}
                    </span>
                  )}
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={toggleSearch} aria-label="Search" className="inline-flex min-h-[44px] min-w-[44px] h-11 w-11 shrink-0 items-center justify-center hover:opacity-40 transition-opacity">
                  <Search className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
                </button>
                {account && (
                  <a href={account.href} aria-label={account.label} title={account.label} className="hidden md:inline-flex h-11 w-11 shrink-0 items-center justify-center hover:opacity-40 transition-opacity">
                    <UserRound className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
                  </a>
                )}
                <button type="button" onClick={handleCartClick} aria-label={`Cart, ${itemCount} ${itemCount === 1 ? "item" : "items"}`} className="relative inline-flex min-h-[44px] min-w-[44px] h-11 w-11 shrink-0 items-center justify-center hover:opacity-40 transition-opacity">
                  <ShoppingBag className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
                  {itemCount > 0 && (
                    <span className="absolute top-1 right-1 w-4 h-4 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[9px] font-bold flex items-center justify-center rounded-full">
                      {itemCount}
                    </span>
                  )}
                </button>
              </>
            )
          )}
        </div>
      </div>
    </header>
  );
}
