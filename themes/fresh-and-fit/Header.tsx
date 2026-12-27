"use client";

/** Small tools and the cart word on the right, the logo in the middle, then the categories. */
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { SectionColourScope } from "@/components/themes/shared/SectionColourScope";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { editable, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { Icon } from "./shared";

/** A path without the preview or hosted store prefix, to tell which link is the current page. */
const bare = (path: string) => path.split(/[?#]/)[0].replace(/^\/(store|theme-preview)\/[^/]+/, "") || "/";

interface NavItem {
  key: string;
  label: string;
  href: string;
  newTab?: boolean;
}

export default function Header() {
  const h = useKitSection("header");
  const { store, headerPages = [], categories = [], products = [], isPreview, isSiteMode, cartDrawerConfig } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = bare(usePathname() ?? "/");
  const account = useShopperAccount(h);
  const wishlist = useWishlist(store?.id ?? null);
  const { openCart, openSearch, isCartOpen } = useUI();
  const { itemCount } = useCart();
  const sampleLogo = useKitDefault("header", "logoText");

  const typed = str(h.logoText).trim();
  const name = (typed && typed !== sampleLogo ? typed : str(store?.name)) || typed;
  const logo = str(h.logoImage) || str(store?.logo_url);

  const pages: NavItem[] = headerPages
    .flatMap((page: any) => [page, ...(page.children ?? [])])
    .map((page: any) => {
      const link = resolveNavPageLink(page, getStoreLink);
      return { key: String(page.id ?? page.href ?? page.title), label: String(page.title), href: link.href, newTab: link.openInNewTab };
    })
    .filter((item: NavItem) => bare(item.href) !== bare(getStoreLink("/")));
  // A shop with no menu yet still lists the categories that have products.
  const groups: NavItem[] =
    pages.length > 0 || isSiteMode
      ? pages
      : categories
          .filter((c: any) => c.slug && products.some((p: any) => p.category_id === c.id || p.product_categories?.some((row: any) => row.category_id === c.id)))
          .map((c: any) => ({ key: String(c.id), label: String(c.name), href: getStoreLink(`/collections/${c.slug}`) }));
  const home: NavItem = { key: "home", label: str(h.allLabel), href: getStoreLink("/") };
  const items = home.label ? [home, ...groups] : groups;

  const onProduct = /^\/product\//.test(pathname);
  const current = (item: NavItem): "page" | "true" | undefined => {
    if (item.key === "home") return onProduct ? "true" : pathname === "/" || pathname === "/collections/all" ? "page" : undefined;
    return bare(item.href) === pathname ? "page" : undefined;
  };

  if (h.enabled === false) return null;

  const bagLabel = str(h.bagLabel);
  const bag = (
    <>
      {h.showCartIcon !== false ? <Icon name="cart" /> : null}
      <span {...editable(isPreview, "bagLabel")}>{bagLabel}</span>
      {itemCount > 0 ? <span className="count">{itemCount > 99 ? "99+" : itemCount}</span> : null}
    </>
  );
  // The heart link always shows once something is saved, so a saved item can be found again.
  const showHeartLink = h.showWishlist !== false && (h.showHearts === true || wishlist.count > 0 || pathname === "/wishlist");

  return (
    <SectionColourScope section={h}>
      <header className="frame ff-header" data-sticky={h.sticky === true || undefined}>
        <div className="utility">
          {h.showSearch === true && !isSiteMode ? (
            <button type="button" className="tool" onClick={openSearch} aria-label={str(h.searchLabel)}>
              <Icon name="search" />
            </button>
          ) : null}
          {account ? (
            <a className="tool" href={account.href} aria-label={account.label}>
              <Icon name="user" />
            </a>
          ) : null}
          {showHeartLink ? <WishlistLink display="icon" className="tool" /> : null}
          {isSiteMode ? null : cartDrawerConfig?.cartType === "page" ? (
            <Link className="cart" href={getStoreLink("/cart")}>
              {bag}
            </Link>
          ) : (
            <button type="button" className="cart" aria-haspopup="dialog" aria-expanded={Boolean(isCartOpen)} onClick={openCart}>
              {bag}
            </button>
          )}
        </div>
        <Link
          className="wordmark"
          href={getStoreLink("/")}
          style={{ "--logo": `${Number(h.logoWidth) || 300}px`, "--logo-m": `${Number(h.logoWidthMobile) || 220}px` } as React.CSSProperties}
        >
          {logo ? <img src={logo} alt={name} /> : <span {...editable(isPreview, "logoText")}>{name}</span>}
          <span className="sr"> {str(h.homeLabel)}</span>
        </Link>
        {items.length > 0 ? (
          <nav aria-label={str(h.navLabel)}>
            <ul className="nav">
              {items.map((item) => (
                <li key={item.key}>
                  <Link href={item.href} aria-current={current(item)} {...(item.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>
    </SectionColourScope>
  );
}
