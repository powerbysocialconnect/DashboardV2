"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, Search, UserRound, X } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { MenuLink } from "@/components/themes/shop-kit/Header";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { CartCountBadge, WheeledCartIcon } from "@/components/themes/streetwear-kit/CartIcon";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { editable, kitHref, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";

const childrenOf = (page: NavPage): NavPage[] => (Array.isArray(page.children) ? page.children : []);

function Announcement() {
  const s = useKitSection("announcement_bar");
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  if (!s.type || s.enabled === false) return null;
  const text = str(s.message).trim();
  const label = str(s.linkLabel).trim();
  const href = kitHref(s.linkUrl, getStoreLink);
  if (!text && !(label && href)) return null;
  return (
    <div className="kl-announce" data-editor-section={isPreview ? "announcement_bar" : undefined}>
      {text ? <span {...editable(isPreview, "message")}>{text}</span> : null}
      {label && href ? (
        <Link href={href}>
          <span {...editable(isPreview, "linkLabel")}>{label}</span>
        </Link>
      ) : null}
    </div>
  );
}

export default function KerblineHeader() {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = usePathname();
  const { openCart, openSearch } = useUI();
  const { itemCount } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dropdown, setDropdown] = useState<number | null>(null);
  const root = useRef<HTMLElement>(null);
  const sampleLogo = useKitDefault("header", "logoText");

  const typed = str(h.logoText).trim();
  const name = (typed && typed !== sampleLogo ? typed : str(store?.name)) || typed || "KERBLINE";
  const menuLabel = str(h.menuLabel) || "Menu";
  const closeLabel = str(h.closeLabel) || "Close";
  const searchLabel = str(h.searchLabel) || "Search";
  const bagLabel = str(h.bagLabel) || "Cart";

  const closeAll = () => {
    setMenuOpen(false);
    setDropdown(null);
  };

  useEffect(() => {
    closeAll();
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen && dropdown === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
    };
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) closeAll();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen, dropdown]);

  const account = useShopperAccount(h);

  if (h.enabled === false) return <Announcement />;

  const currentAttr = (page: NavPage) => {
    const { href, external } = resolveNavPageLink(page, getStoreLink);
    return !external && href === pathname ? ("page" as const) : undefined;
  };

  return (
    <>
      <Announcement />
      <header className="kl-header" ref={root} data-sticky={h.sticky !== false || undefined}>
        <div className="kl-header-inner">
          <div className="kl-header-left">
            {headerPages.length > 0 ? (
              <button
                type="button"
                className="kl-burger"
                aria-expanded={menuOpen}
                aria-label={menuOpen ? closeLabel : menuLabel}
                onClick={() => setMenuOpen((v) => !v)}
              >
                {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              </button>
            ) : null}
            <Link href={getStoreLink("/")} className="kl-brand" onClick={closeAll}>
              {store?.logo_url ? <img src={store.logo_url} alt={name} /> : <span {...editable(isPreview, "logoText")}>{name}</span>}
            </Link>
          </div>

          <nav aria-label={menuLabel}>
            <ul className="kl-nav">
              {headerPages.map((page, idx) => {
                const subs = childrenOf(page);
                if (subs.length === 0) {
                  return (
                    <li key={`${page.title}-${idx}`} className="kl-nav-item">
                      <MenuLink page={page} className="kl-nav-link" onClick={closeAll} aria-current={currentAttr(page)} />
                    </li>
                  );
                }
                const isOpen = dropdown === idx;
                return (
                  <li key={`${page.title}-${idx}`} className="kl-nav-item">
                    <button
                      type="button"
                      className="kl-nav-link"
                      aria-expanded={isOpen}
                      aria-haspopup="menu"
                      onClick={() => setDropdown((v) => (v === idx ? null : idx))}
                    >
                      <span>{page.title}</span>
                      <ChevronDown size={14} aria-hidden="true" />
                    </button>
                    {isOpen ? (
                      <div className="kl-dropdown" role="menu">
                        {subs.map((sub, i) => (
                          <MenuLink key={`${sub.title}-${i}`} page={sub} className="kl-dropdown-link" onClick={closeAll} />
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="kl-utilities">
            {!isSiteMode ? (
              <>
                <button
                  type="button"
                  className="kl-icon-btn"
                  aria-label={searchLabel}
                  onClick={() => {
                    closeAll();
                    openSearch();
                  }}
                >
                  <Search size={18} aria-hidden="true" />
                </button>
                {h.showWishlist !== false ? <WishlistLink display="icon" className="kl-icon-btn" /> : null}
                {account ? (
                  <a href={account.href} className="kl-icon-btn kl-account" data-no-menu={headerPages.length === 0 || undefined} aria-label={account.label}>
                    <UserRound size={18} aria-hidden="true" />
                  </a>
                ) : null}
                <button
                  type="button"
                  className="kl-icon-btn"
                  aria-label={itemCount > 0 ? `${bagLabel} (${itemCount})` : bagLabel}
                  onClick={() => {
                    closeAll();
                    openCart();
                  }}
                >
                  <WheeledCartIcon variant="kerbline" />
                  <CartCountBadge count={itemCount} />
                </button>
              </>
            ) : null}
          </div>
        </div>

        {menuOpen ? (
          <nav className="kl-mobile-menu" aria-label={menuLabel}>
            {headerPages.map((page, idx) => {
              const subs = childrenOf(page);
              if (subs.length === 0) {
                return (
                  <MenuLink
                    key={`${page.title}-${idx}`}
                    page={page}
                    className="kl-mobile-row"
                    onClick={closeAll}
                    aria-current={currentAttr(page)}
                  />
                );
              }
              return (
                <React.Fragment key={`${page.title}-${idx}`}>
                  <div className="kl-mobile-row">
                    <span>{page.title}</span>
                    <ChevronDown size={14} aria-hidden="true" />
                  </div>
                  <div className="kl-mobile-sub">
                    {subs.map((sub, i) => (
                      <MenuLink key={`${sub.title}-${i}`} page={sub} onClick={closeAll} />
                    ))}
                  </div>
                </React.Fragment>
              );
            })}
            {account ? (
              <a href={account.href} className="kl-mobile-row" onClick={closeAll}>
                <span {...editable(isPreview, "accountLabel")}>{account.label}</span>
              </a>
            ) : null}
          </nav>
        ) : null}
      </header>
    </>
  );
}
