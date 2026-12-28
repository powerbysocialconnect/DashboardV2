"use client";

/** Logo left, menu in the middle, search, wishlist, account and cart on the right. */
import React, { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, Search, User } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { DesktopMenu, PhoneMenu } from "@/components/themes/shop-kit/Header";
import { editable, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import { CartButton } from "@/components/themes/streetwear-kit/CartIcon";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";

export default function Header() {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const { openSearch } = useUI();
  const pathname = usePathname() ?? "";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sampleLogo = useKitDefault("header", "logoText");

  const typed = str(h.logoText).trim();
  const name = (typed && typed !== sampleLogo ? typed : str(store?.name)) || typed;
  // The sample name just fits a phone in full size; other names of this length may not.
  const longName = name.length > 8 && name !== sampleLogo;
  const account = useShopperAccount(h);
  const searchLabel = str(h.searchLabel) || "Search";
  const menuLabel = str(h.menuLabel) || "Menu";
  // A new shop with no menu pages yet still gets a way into the catalogue.
  const navPages =
    headerPages.length > 0 || isSiteMode ? headerPages : [{ title: "Catalog", slug: "", href: "/collections/all", auto: true }];
  const onProduct = /\/product\//.test(pathname);

  if (h.enabled === false) return null;

  const logo = store?.logo_url ? (
    <img src={store.logo_url} alt={name} />
  ) : (
    <>
      <span data-long={longName || undefined} {...editable(isPreview, "logoText")}>{name}</span>
      {h.showLogoMark !== false ? <i aria-hidden="true" /> : null}
    </>
  );

  return (
    <header className="sb-header" data-sticky={h.sticky !== false || undefined} data-product={onProduct || undefined}>
      <div className="sb-bar">
        {navPages.length > 0 ? (
          <button
            ref={menuButton}
            type="button"
            className="sb-icon sb-burger"
            aria-expanded={menuOpen}
            aria-label={menuLabel}
            onClick={() => setMenuOpen(true)}
          >
            <Menu aria-hidden="true" />
          </button>
        ) : null}
        <Link href={getStoreLink("/")} className="sb-logo pc-heading">
          {logo}
        </Link>
        <div className="sb-nav">
          <DesktopMenu pages={navPages} panels={[]} itemIcon={<ArrowUpRight aria-hidden="true" />} />
        </div>
        <div className="sb-actions">
          {!isSiteMode ? (
            <button type="button" className="sb-icon" onClick={openSearch} aria-label={searchLabel}>
              <Search aria-hidden="true" />
            </button>
          ) : null}
          {h.showWishlist !== false ? <WishlistLink display="icon" className="sb-wishlist-link" /> : null}
          {account ? (
            <a href={account.href} className="sb-icon sb-account" aria-label={account.label}>
              <User aria-hidden="true" />
            </a>
          ) : null}
          {!isSiteMode ? <CartButton variant="stillblock" label={str(h.bagLabel) || "Cart"} /> : null}
        </div>
      </div>
      {menuOpen ? (
        <PhoneMenu
          pages={navPages}
          title={menuLabel}
          closeLabel={str(h.closeLabel) || "Close"}
          itemIcon={<ArrowUpRight aria-hidden="true" />}
          onClose={() => {
            setMenuOpen(false);
            menuButton.current?.focus();
          }}
        />
      ) : null}
    </header>
  );
}
