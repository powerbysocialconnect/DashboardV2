"use client";

import React, { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { STOREFRONT_LOGO_HEADER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { listSocialLinks } from "@/lib/social/links";
import { cn } from "@/lib/utils";

const IMG = "/themes/it-girl";

const noSubscription = () => () => {};

export const ItGirlAnnouncementContext = createContext<any>(null);

const DEMO_NAV_ITEMS = [
  { id: "home", title: "Home", href: "/" },
  { id: "shop", title: "Shop all", href: "/collections/all" },
  {
    id: "collections",
    title: "Collections",
    href: "/collections/all",
    children: [
      { id: "dresses", title: "Dresses", href: "/collections/all" },
      { id: "heels", title: "Heels", href: "/collections/all" },
      { id: "bags", title: "Bags", href: "/collections/all" },
      { id: "occasionwear", title: "Occasionwear", href: "/collections/all" },
    ],
  },
  { id: "contact", title: "Contact", href: "#footer" },
];

export default function ItGirlHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const announcementSection = useContext(ItGirlAnnouncementContext);
  const { store, headerPages, sections, cartDrawerConfig, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const { openCart, openSearch } = useUI();
  const { items } = useCart();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopMenuOpen, setDesktopMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  // False on the server and while hydrating, true after, so both renders match.
  const mounted = useSyncExternalStore(noSubscription, () => true, () => false);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const [scrimTop, setScrimTop] = useState(96);

  const totalCount = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const headerSection = sections?.find((s: any) => s.type === "header") || {};
  const account = useShopperAccount(headerSection);
  const isSticky = headerSection.sticky === true;
  const storeName = store?.name || headerSection.logoText || "It Girl";
  const wordmarkUrl = headerSection.wordmarkImage || `${IMG}/header/it-girl-wordmark.svg`;
  const searchPlaceholder = headerSection.searchPlaceholder || t.searchPlaceholder || "Search";

  const showAnnouncement = announcementSection && announcementSection.enabled !== false;
  const announceText =
    announcementSection?.text ?? "Explore the occasion edit";
  const announceBg = announcementSection?.bgColor || announcementSection?.backgroundColor;
  const announceFg = announcementSection?.textColor;
  const announceLink = announcementSection?.linkUrl || announcementSection?.link || "";
  const showAnnounceSocials = announcementSection?.showSocialLinks !== false;
  const socialEntries = listSocialLinks(store?.social_links);
  const instagramUrl = socialEntries.find((s) => s.platform === "instagram")?.href || (isPreview ? "#" : "");
  const tiktokUrl = socialEntries.find((s) => s.platform === "tiktok")?.href || (isPreview ? "#" : "");

  const hasRealNav = Array.isArray(headerPages) && headerPages.length > 0;
  const navItems: any[] = hasRealNav ? headerPages : DEMO_NAV_ITEMS;

  const handleCartClick = () => {
    if (cartDrawerConfig?.cartType === "page") {
      router.push(getStoreLink("/cart"));
    } else {
      openCart();
    }
  };

  const closeMobileMenu = (returnFocus = false) => {
    setMobileOpen(false);
    if (returnFocus) {
      requestAnimationFrame(() => menuBtnRef.current?.focus());
    }
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const updateScrim = () => {
      const rect = drawerRef.current?.getBoundingClientRect();
      if (rect) setScrimTop(Math.max(0, Math.round(rect.bottom)));
    };
    updateScrim();
    window.addEventListener("resize", updateScrim);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMobileMenu(true);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", updateScrim);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  const handleMobileSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    closeMobileMenu(false);
    if (q) {
      router.push(getStoreLink(`/collections/all?q=${encodeURIComponent(q)}`));
    } else {
      openSearch();
    }
  };

  return (
    <>
      {showAnnouncement && (announceText || isPreview) && (
        <EditorSectionMarker
          sectionId={announcementSection.id || "announcement_bar"}
          label="Announcement Bar"
          isPreview={isPreview}
          section={announcementSection}
        >
          <div
            className="ig-announce-bar"
            style={{
              ...(announceBg ? { backgroundColor: announceBg } : {}),
              ...(announceFg ? { color: announceFg } : {}),
            }}
          >
            {showAnnounceSocials && (instagramUrl || tiktokUrl) && (
              <div className="ig-announce-socials">
                {instagramUrl && (
                  <a
                    href={instagramUrl}
                    aria-label="Instagram"
                    target={instagramUrl.startsWith("http") ? "_blank" : undefined}
                    rel={instagramUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                  >
                    <img src={`${IMG}/icons/instagram.svg`} alt="" width={14} height={14} />
                  </a>
                )}
                {tiktokUrl && (
                  <a
                    href={tiktokUrl}
                    aria-label="TikTok"
                    target={tiktokUrl.startsWith("http") ? "_blank" : undefined}
                    rel={tiktokUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                  >
                    <img src={`${IMG}/icons/tiktok.svg`} alt="" width={14} height={14} />
                  </a>
                )}
              </div>
            )}
            {announceLink ? (
              <Link
                href={announceLink.startsWith("http") ? announceLink : getStoreLink(announceLink)}
                className="ig-announce-link"
                data-editor-field={isPreview ? "text" : undefined}
              >
                {announceText}
              </Link>
            ) : (
              <span
                className="ig-announce-link"
                data-editor-field={isPreview ? "text" : undefined}
              >
                {announceText}
              </span>
            )}
          </div>
        </EditorSectionMarker>
      )}
      <header
        className={cn(
          "ig-site-header",
          isSticky && "ig-header-sticky"
        )}
      >
        <div className="ig-header-main">
          <div className="ig-header-left">
            <button
              type="button"
              id="desktop-search-toggle"
              onClick={openSearch}
              aria-label={t.searchProducts}
              aria-controls="desktop-search-panel"
              className="ig-icon-btn ig-desktop-only"
            >
              <img src={`${IMG}/icons/search.svg`} alt="" width={21} height={21} />
            </button>
            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => (mobileOpen ? closeMobileMenu(false) : setMobileOpen(true))}
              aria-expanded={mobileOpen}
              aria-controls="ig-mobile-drawer"
              aria-label={mobileOpen ? "Close menu" : t.menu}
              className="ig-icon-btn ig-mobile-only"
            >
              <img
                src={`${IMG}/icons/${mobileOpen ? "close" : "menu"}.svg`}
                alt=""
                width={22}
                height={22}
              />
            </button>
          </div>

          <Link
            href={getStoreLink("/")}
            className="ig-header-logo"
            aria-label={`${storeName} home`}
          >
            {store?.logo_url ? (
              <img
                src={store.logo_url}
                alt={storeName}
                className={cn(STOREFRONT_LOGO_HEADER_CLASSES, "max-h-[56px]")}
              />
            ) : isPreview ? (
              <img
                src={wordmarkUrl}
                alt={storeName}
                data-editor-field="wordmarkImage"
                className="ig-wordmark-img"
              />
            ) : (
              <span className="ig-header-wordmark-text">{storeName}</span>
            )}
          </Link>

          <div className="ig-header-right">
            <span className="ig-desktop-only">
              <WishlistLink display="icon" />
            </span>
            {account && (
              <a href={account.href} aria-label={account.label} title={account.label} className="ig-icon-btn ig-desktop-only">
                <img src={`${IMG}/icons/user.svg`} alt="" width={21} height={21} />
              </a>
            )}
            <button
              type="button"
              onClick={handleCartClick}
              aria-label={t.shoppingCart}
              className="ig-icon-btn"
            >
              <img src={`${IMG}/icons/bag.svg`} alt="" width={21} height={21} />
              {totalCount > 0 && (
                <span className="ig-bag-badge">{totalCount}</span>
              )}
            </button>
          </div>
        </div>

        {navItems.length > 0 && (
          <nav className="ig-desktop-nav" aria-label="Primary">
            {navItems.map((page, idx) => {
              if (hasRealNav) {
                return (
                  <StorefrontNavLink
                    key={page.id || `${page.slug}-${idx}`}
                    page={page}
                    allowDropdown
                    className="ig-nav-link"
                  />
                );
              }
              const hasChildren = Array.isArray(page.children) && page.children.length > 0;
              if (hasChildren) {
                return (
                  <div
                    key={page.id || idx}
                    className="ig-nav-dropdown-wrap"
                    onMouseEnter={() => setDesktopMenuOpen(true)}
                    onMouseLeave={() => setDesktopMenuOpen(false)}
                  >
                    <button
                      type="button"
                      className="ig-nav-link ig-nav-dropdown-btn"
                      aria-expanded={desktopMenuOpen}
                      onClick={() => setDesktopMenuOpen((v) => !v)}
                    >
                      <span>{page.title}</span>
                      <img src={`${IMG}/icons/down.svg`} alt="" width={12} height={12} />
                    </button>
                    {desktopMenuOpen && (
                      <div className="ig-nav-dropdown-menu">
                        {page.children.map((child: any, cIdx: number) => (
                          <Link
                            key={child.id || cIdx}
                            href={getStoreLink(child.href || "/collections/all")}
                            onClick={() => setDesktopMenuOpen(false)}
                          >
                            {child.title}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }
              const isHash = typeof page.href === "string" && page.href.startsWith("#");
              const isActive =
                mounted &&
                page.href === "/" &&
                (pathname === "/" ||
                  pathname?.startsWith("/theme-preview") ||
                  pathname === getStoreLink("/"));
              return (
                <Link
                  key={page.id || idx}
                  href={isHash ? page.href : getStoreLink(page.href || "/")}
                  className={cn("ig-nav-link", isActive && "is-active")}
                >
                  {page.title}
                </Link>
              );
            })}
          </nav>
        )}

        {mobileOpen && (
          <div
            ref={drawerRef}
            id="ig-mobile-drawer"
            className="ig-mobile-drawer"
          >
            <form className="ig-mobile-search" onSubmit={handleMobileSearch} role="search">
              <img src={`${IMG}/icons/search.svg`} alt="" width={18} height={18} />
              <label htmlFor="ig-mobile-search-input" className="sr-only">
                Search
              </label>
              <input
                id="ig-mobile-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
              />
            </form>
            <nav aria-label="Mobile menu">
              <ul className="ig-mobile-nav-list">
                {navItems.map((page, idx) => {
                  const hasChildren = Array.isArray((page as any).children) && (page as any).children.length > 0;
                  if (hasChildren) {
                    return (
                      <MobileDropdownItem
                        key={page.id || `${page.slug}-${idx}`}
                        page={page}
                        getStoreLink={getStoreLink}
                        onNavigate={() => closeMobileMenu(false)}
                      />
                    );
                  }
                  if (!hasRealNav) {
                    const isHash = typeof page.href === "string" && page.href.startsWith("#");
                    return (
                      <li
                        key={page.id || idx}
                        className="ig-mobile-nav-item"
                        onClick={() => closeMobileMenu(false)}
                      >
                        <Link
                          href={isHash ? page.href : getStoreLink(page.href || "/")}
                          className="ig-mobile-nav-link"
                        >
                          {page.title}
                        </Link>
                      </li>
                    );
                  }
                  return (
                    <li
                      key={page.id || `${page.slug}-${idx}`}
                      className="ig-mobile-nav-item"
                      onClick={() => closeMobileMenu(false)}
                    >
                      <StorefrontNavLink
                        page={page}
                        className="ig-mobile-nav-link"
                      />
                    </li>
                  );
                })}
                <li className="ig-mobile-nav-item ig-mobile-wishlist-row" onClick={() => closeMobileMenu(false)}>
                  <WishlistLink display="text" className="ig-mobile-wishlist-link" />
                </li>
                {account && (
                  <li className="ig-mobile-nav-item">
                    <a href={account.href} className="ig-mobile-nav-link" onClick={() => closeMobileMenu(false)}>
                      {account.label}
                    </a>
                  </li>
                )}
              </ul>
            </nav>
          </div>
        )}
      </header>

      {mobileOpen && (
        <div
          className="ig-mobile-scrim"
          style={{ top: `${scrimTop}px` }}
          aria-hidden="true"
          onClick={() => closeMobileMenu(true)}
        />
      )}
    </>
  );
}

function MobileDropdownItem({
  page,
  getStoreLink,
  onNavigate,
}: {
  page: any;
  getStoreLink: (path: string) => string;
  onNavigate: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const children = Array.isArray(page.children) ? page.children : [];

  return (
    <li className="ig-mobile-nav-item">
      <button
        type="button"
        className="ig-mobile-nav-trigger"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span>{page.title || page.label}</span>
        <img src={`${IMG}/icons/down.svg`} alt="" width={14} height={14} />
      </button>
      {expanded && (
        <ul className="ig-mobile-sublist">
          {children.map((child: any, cIdx: number) => (
            <li key={child.id || `${child.slug}-${cIdx}`}>
              <Link
                href={child.href?.startsWith("http") ? child.href : getStoreLink(child.href || `/${child.slug}`)}
                onClick={onNavigate}
              >
                {child.title || child.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
