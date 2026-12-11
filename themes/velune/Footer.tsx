"use client";

import React from "react";
import Link from "next/link";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { SocialLinks } from "@/components/themes/shared/SocialLinks";
import { listSocialLinks } from "@/lib/social/links";

const SHOP_LINKS = [
  { label: "New arrivals", href: "/collections/all?sort=newest" },
  { label: "All products", href: "/collections/all" },
];

export default function VeluneFooter() {
  const { store, footerPages, sections, showPlatformBadge } = useStorefront();
  const getStoreLink = useStoreLink();

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = footerSection.brandName || store?.name || "";
  const description = footerSection.brandDescription || store?.footer_description || "";
  const copyrightText =
    footerSection.copyrightText || `© ${new Date().getFullYear()} ${storeName}`;
  const hideBadge = showPlatformBadge === false;
  const footerStyle = footerSection.style || "full";
  const hasSocials =
    footerSection.showSocialLinks !== false && listSocialLinks(store?.social_links).length > 0;

  if (footerStyle === "minimal") {
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-bg)] py-2">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4">
          <Link href={getStoreLink("/")} className="pc-footer-wordmark inline-flex items-center min-h-[44px] min-w-[44px] pc-heading text-lg md:text-xl text-[var(--pc-text)]">
            {storeName}
          </Link>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            {SHOP_LINKS.map((item) => (
              <Link
                key={item.label}
                href={getStoreLink(item.href)}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[13px] text-[var(--pc-text)] hover:opacity-70"
              >
                {item.label}
              </Link>
            ))}
            {footerPages.map((page) => (
              <Link
                key={page.slug}
                href={getStoreLink(`/${page.slug}`)}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[13px] text-[var(--pc-text)] hover:opacity-70"
              >
                {page.title}
              </Link>
            ))}
            {hasSocials && <SocialLinks links={store?.social_links} className="flex flex-wrap items-center justify-center gap-2" iconClassName="w-4 h-4" />}
            <span className="text-[12px] text-[var(--pc-muted)]">{copyrightText}</span>
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[44px] text-[11px] text-[var(--pc-muted)] hover:text-[var(--pc-text)] underline underline-offset-2"
              >
                Built with PixeoCommerce
              </a>
            )}
          </div>
        </div>
      </footer>
    );
  }

  if (footerStyle === "columns") {
    const colCount = 1 + 1 + (footerPages.length > 0 ? 1 : 0) + (hasSocials ? 1 : 0);
    const colsClass =
      colCount >= 4
        ? "md:grid-cols-4"
        : colCount === 3
        ? "md:grid-cols-3"
        : "md:grid-cols-2";
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] py-16">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className={`grid grid-cols-1 ${colsClass} gap-10 pb-10 border-b border-[var(--pc-border)]`}>
            <div className="space-y-3">
              <Link href={getStoreLink("/")} className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] pc-heading text-lg tracking-[0.2em] uppercase text-[var(--pc-text)] inline-block">
                {storeName}
              </Link>
              {description && (
                <p className="text-sm text-[var(--pc-muted)] max-w-xs leading-relaxed">{description}</p>
              )}
            </div>
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--pc-text)]">Shop</p>
              <div className="flex flex-col gap-2">
                {SHOP_LINKS.map((item) => (
                  <Link
                    key={item.label}
                    href={getStoreLink(item.href)}
                    className="inline-flex items-center min-h-[44px] md:min-h-0 text-xs uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
            {footerPages.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--pc-text)]">Links</p>
                <div className="flex flex-col gap-2">
                  {footerPages.map((page) => (
                    <Link
                      key={page.slug}
                      href={getStoreLink(`/${page.slug}`)}
                      className="inline-flex items-center min-h-[44px] md:min-h-0 text-xs uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
                    >
                      {page.title}
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {hasSocials && <div><SocialLinks links={store?.social_links} /></div>}
          </div>
          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-[11px] uppercase tracking-[0.25em] text-[var(--pc-muted)]">{copyrightText}</p>
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[10px] text-[var(--pc-muted)] hover:text-[var(--pc-text)] underline underline-offset-2"
              >
                Built with PixeoCommerce
              </a>
            )}
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] py-16">
      <div className="max-w-4xl mx-auto px-4 text-center space-y-6">
        <div className="flex justify-center">
          <Link href={getStoreLink("/")}>
            {store?.logo_url ? (
              <img
                src={store.logo_url}
                alt={storeName}
                className={STOREFRONT_LOGO_FOOTER_CLASSES}
              />
            ) : (
              <span className="pc-heading text-xl tracking-[0.2em] uppercase text-[var(--pc-text)]">
                {storeName}
              </span>
            )}
          </Link>
        </div>
        {description && (
          <p className="text-sm text-[var(--pc-muted)] max-w-xl mx-auto leading-relaxed">
            {description}
          </p>
        )}
        {footerSection.showSocialLinks !== false && <SocialLinks links={store?.social_links} />}
        {footerPages.length > 0 && (
          <div className="flex flex-wrap justify-center gap-6">
            {footerPages.map((page) => (
              <Link
                key={page.slug}
                href={getStoreLink(`/${page.slug}`)}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-xs uppercase tracking-[0.18em] text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
              >
                {page.title}
              </Link>
            ))}
          </div>
        )}
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-[0.25em] text-[var(--pc-muted)]">
            {copyrightText}
          </p>
          {!hideBadge && (
            <p className="text-[10px] text-[var(--pc-muted)] tracking-[0.12em]">
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--pc-text)] underline underline-offset-2 transition-colors"
              >
                Built with PixeoCommerce
              </a>
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}
