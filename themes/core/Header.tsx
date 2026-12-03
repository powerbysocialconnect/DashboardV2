"use client";

import React from "react";
import Link from "next/link";
import { Menu, Search, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";
import { STOREFRONT_LOGO_HEADER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";

export default function CoreHeader() {
  const { store, sections } = useStorefront();
  const getStoreLink = useStoreLink();
  const { toggleSidebar, toggleSearch, toggleCart } = useUI();
  const { itemCount } = useCart();

  const headerSection = sections?.find((s: any) => s.type === "header") || {};
  const isSticky = headerSection.sticky !== false;
  const storeName = headerSection.logoText || store?.name || "";
  const logoUrl = store?.logo_url;

  return (
    <header
      className={cn(
        "z-50 w-full bg-[color-mix(in_srgb,var(--pc-bg)_95%,transparent)] backdrop-blur-sm border-b border-[var(--pc-border)] pc-body",
        isSticky ? "sticky top-0" : "relative"
      )}
    >
      <div className="max-w-[1600px] mx-auto h-16 md:h-20 grid grid-cols-3 items-center px-4 md:px-8 lg:px-12">
        <div className="flex items-center">
          <button onClick={toggleSidebar} className="p-2 -ml-2 hover:opacity-40 transition-opacity">
            <Menu className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
          </button>
        </div>
        <div className="flex min-w-0 justify-center items-center px-1 sm:px-2">
          <Link
            href={getStoreLink("/")}
            className="flex max-w-full items-center justify-center transition-transform active:scale-95"
          >
            {logoUrl ? (
              <img src={logoUrl} alt={storeName} className={STOREFRONT_LOGO_HEADER_CLASSES} />
            ) : (
              <span
                className="pc-heading text-lg md:text-2xl font-black tracking-[0.3em] uppercase whitespace-nowrap"
                style={{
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
        <div className="flex justify-end items-center space-x-2 md:space-x-6">
          <button onClick={toggleSearch} className="p-2 hover:opacity-40 transition-opacity">
            <Search className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
          </button>
          <button onClick={toggleCart} className="p-2 relative hover:opacity-40 transition-opacity">
            <ShoppingBag className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
            {itemCount > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[9px] font-bold flex items-center justify-center rounded-full">
                {itemCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
