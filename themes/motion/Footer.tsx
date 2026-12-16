"use client";

import React from "react";
import Link from "next/link";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { SocialLinks } from "@/components/themes/shared/SocialLinks";

export default function MotionFooter() {
  const { store, footerPages, sections, showPlatformBadge, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = store?.name || footerSection.brandName || "";
  const description = footerSection.brandDescription || store?.footer_description || "";
  const copyrightText =
    footerSection.copyrightText || `© ${new Date().getFullYear()} ${storeName}`;
  const hideBadge = showPlatformBadge === false;
  const footerStyle = footerSection.style || "full";

  if (footerStyle === "minimal") {
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-bg)] py-2">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4">
          <div className="flex w-full sm:w-auto min-w-0 items-center justify-between sm:justify-start gap-x-5">
            <Link href={getStoreLink("/")} className="pc-footer-wordmark inline-flex items-center min-h-[44px] min-w-[44px] pc-heading text-lg md:text-xl text-[var(--pc-text)] min-w-0 break-words">
              {storeName}
            </Link>
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-[44px] after:-translate-y-1/2 after:content-[''] leading-none underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity shrink-0 whitespace-nowrap"
              >
                Built with PixeoCommerce
              </a>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5">
            {footerSection.showSocialLinks !== false && <SocialLinks links={store?.social_links} className="flex flex-wrap justify-center" />}
            {footerPages.map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[13px] text-[var(--pc-text)] hover:opacity-70"
              />
            ))}
            {footerSection.copyrightText ? (
              <span className="text-[12px] text-[var(--pc-muted)]">{copyrightText}</span>
            ) : null}
          </div>
        </div>
      </footer>
    );
  }

  if (footerStyle === "columns") {
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] py-16">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-10 border-b border-[var(--pc-border)]">
            <div className="space-y-3">
              <Link href={getStoreLink("/")} className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] pc-heading text-lg tracking-[0.2em] uppercase text-[var(--pc-text)] inline-block">
                {storeName}
              </Link>
              {description && (
                <p data-editor-field={isPreview ? "brandDescription" : undefined} className="text-sm text-[var(--pc-muted)] max-w-xs leading-relaxed">{description}</p>
              )}
            </div>
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--pc-text)]">Links</p>
              <div className="flex flex-col gap-2">
                {footerPages.map((page, idx) => (
                  <StorefrontNavLink
                    key={page.id || `${page.slug}-${idx}`}
                    page={page}
                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-xs uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
                  />
                ))}
              </div>
            </div>
            <div>{footerSection.showSocialLinks !== false && <SocialLinks links={store?.social_links} />}</div>
          </div>
          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-[11px] uppercase tracking-[0.25em] text-[var(--pc-muted)]">{copyrightText}</p>
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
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
          <p data-editor-field={isPreview ? "brandDescription" : undefined} className="text-sm text-[var(--pc-muted)] max-w-xl mx-auto leading-relaxed">
            {description}
          </p>
        )}
        {footerSection.showSocialLinks !== false && <SocialLinks links={store?.social_links} />}
        {footerPages.length > 0 && (
          <div className="flex flex-wrap justify-center gap-6">
            {footerPages.map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-xs uppercase tracking-[0.18em] text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
              />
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
                className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-[44px] after:-translate-y-1/2 after:content-[''] underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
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
