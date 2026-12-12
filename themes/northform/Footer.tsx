"use client";

import React from "react";
import Link from "next/link";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";

export default function NorthformFooter() {
  const { store, footerPages, sections, currency, isPreview, showPlatformBadge } = useStorefront();
  const getStoreLink = useStoreLink();

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = store?.name || footerSection.brandName || "";
  const description = footerSection.brandDescription || store?.footer_description || "";
  const footerStyle = footerSection.style || "full";
  const showPageLinks = footerStyle !== "minimal";
  const hideBadge = showPlatformBadge === false;
  const copyrightText =
    footerSection.copyrightText ||
    `© ${new Date().getFullYear()} ${storeName}`.trim();

  const socialLinks = store?.social_links && typeof store.social_links === "object"
    ? Object.entries(store.social_links as Record<string, string>).filter(
        ([, url]) => typeof url === "string" && url.trim().length > 0
      )
    : [];

  return (
    <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] pt-14 pb-6 px-4 md:px-10">
      <div className="max-w-[1440px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12">
          <div className="md:col-span-5 space-y-4">
            <Link href={getStoreLink("/")} className="inline-flex items-center">
              {store?.logo_url ? (
                <img
                  src={store.logo_url}
                  alt={storeName}
                  className={STOREFRONT_LOGO_FOOTER_CLASSES}
                />
              ) : (
                <span className="text-base font-extrabold tracking-[0.16em] uppercase text-[var(--pc-text)]">
                  {storeName}
                </span>
              )}
            </Link>
            {description && (
              <p data-editor-field={isPreview ? "brandDescription" : undefined} className="text-xs text-[var(--pc-muted)] max-w-xs leading-relaxed">
                {description}
              </p>
            )}
            {socialLinks.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {socialLinks.map(([platform, url]) => (
                  <a
                    key={platform}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-full border border-[var(--pc-border)] text-[10px] uppercase tracking-[0.12em] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
                  >
                    {platform}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-7 flex flex-wrap gap-x-10 gap-y-4 md:justify-end items-start">
            {(showPageLinks ? footerPages : []).map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                className="text-[11px] uppercase tracking-[0.12em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              />
            ))}
            <Link
              href={getStoreLink("/collections/all")}
              className="text-[11px] uppercase tracking-[0.12em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
            >
              Shop all
            </Link>
          </div>
        </div>

        <div className="border-t border-[var(--pc-border)] pt-5 flex flex-wrap items-center justify-between gap-4 text-[10px] text-[var(--pc-muted)] uppercase tracking-[0.12em]">
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>{copyrightText}</span>
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-[44px] after:-translate-y-1/2 after:content-[''] normal-case tracking-normal leading-none underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
              >
                Built with PixeoCommerce
              </a>
            )}
          </span>
          <span>{currency}</span>
        </div>
      </div>
    </footer>
  );
}
