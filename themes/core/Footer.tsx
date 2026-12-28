"use client";

import React from "react";
import Link from "next/link";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { footerLine } from "@/lib/themes/footerLine";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { SocialLinks } from "@/components/themes/shared/SocialLinks";
import { resolveOptionalCopy } from "./footerCopy";

export default function CoreFooter() {
  const { store, footerPages, sections, showPlatformBadge, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = store?.name || footerSection.brandName || "";
  const headline = store?.footer_headline || "";
  const description = footerLine(footerSection.brandDescription, store?.footer_description);
  const showSocial = footerSection.showSocialLinks !== false;
  const copyrightText =
    resolveOptionalCopy(footerSection.copyrightText, `© ${new Date().getFullYear()} ${storeName}`);
  const hideBadge = showPlatformBadge === false;
  const footerStyle = footerSection.style || "full";

  if (footerStyle === "minimal") {
    return (
      <footer className="py-10 border-t border-[var(--pc-border)] bg-[var(--pc-bg)]">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-y-4 gap-x-5">
            <Link href={getStoreLink("/")} className="min-h-[44px] inline-flex items-center pc-heading text-sm font-bold uppercase tracking-[0.2em] text-[var(--pc-text)]">
              {storeName}
            </Link>
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-[44px] after:-translate-y-1/2 after:content-[''] leading-none underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity whitespace-nowrap"
              >
                Built with PixeoCommerce
              </a>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6">
            {footerPages.map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                className="min-h-[44px] inline-flex items-center px-2 text-[11px] font-bold uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              />
            ))}
            {copyrightText && <span className="text-[10px] text-[var(--pc-muted)] uppercase tracking-[0.2em]">
              {copyrightText}
            </span>}
          </div>
        </div>
      </footer>
    );
  }

  if (footerStyle === "columns") {
    return (
      <footer className="py-16 border-t border-[var(--pc-border)] bg-[var(--pc-bg)]">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12">
          <div className="grid grid-cols-1 md:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] gap-8 pb-8 border-b border-[var(--pc-border)]">
            <div className="space-y-3">
              <Link href={getStoreLink("/")} className="min-h-[44px] inline-flex items-center pc-heading text-lg font-bold uppercase tracking-[0.2em] text-[var(--pc-text)]">
                {storeName}
              </Link>
              {description && (
                <p data-editor-field={isPreview ? "brandDescription" : undefined} className="text-xs leading-relaxed text-[var(--pc-muted)] max-w-xs">{description}</p>
              )}
            </div>
            {footerPages.length > 0 && <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--pc-text)]">Links</p>
              <div className="flex flex-col gap-1">
                {footerPages.map((page, idx) => (
                  <StorefrontNavLink
                    key={page.id || `${page.slug}-${idx}`}
                    page={page}
                    className="min-h-[44px] inline-flex items-center text-xs text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
                  />
                ))}
              </div>
            </div>}
              {showSocial && (
                <SocialLinks
                  links={store?.social_links}
                  className="flex flex-wrap items-center gap-4"
                  iconClassName="w-5 h-5"
                />
              )}
          </div>
          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-[10px] text-[var(--pc-muted)] uppercase tracking-[0.25em]">{copyrightText}</p>
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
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
    <footer className="py-10 md:py-14 border-t border-[var(--pc-border)] bg-[var(--pc-bg)]">
      <div className="max-w-4xl mx-auto px-4 flex flex-col items-center text-center">
        <div className="mb-10">
          <Link href={getStoreLink("/")} className="min-h-[44px] inline-flex items-center group">
            {store?.logo_url ? (
              <img src={store.logo_url} alt={storeName} className={STOREFRONT_LOGO_FOOTER_CLASSES} />
            ) : (
              <div className="w-12 h-12 bg-[var(--pc-accent)] rounded-lg flex items-center justify-center text-[var(--pc-accent-text)] font-black text-xl group-hover:scale-105 transition-transform">
                {storeName.charAt(0).toUpperCase()}
              </div>
            )}
          </Link>
        </div>

        {(headline || description) && (
          <div className="mb-12 space-y-4 max-w-2xl">
            {headline && (
              <h2 className="pc-heading text-xl md:text-2xl font-bold tracking-tight text-[var(--pc-text)]">
                {headline}
              </h2>
            )}
            {description && (
              <p data-editor-field={isPreview ? "brandDescription" : undefined} className="text-[14px] leading-relaxed text-[var(--pc-muted)] font-normal">
                {description}
              </p>
            )}
          </div>
        )}

        {showSocial && (
          <SocialLinks
            links={store?.social_links}
            className="flex flex-wrap items-center justify-center gap-8 mb-16"
            iconClassName="w-6 h-6"
          />
        )}

        {footerPages.length > 0 && (
          <div className="flex flex-wrap justify-center gap-x-8 gap-y-2 mb-12">
            {footerPages.map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                className="min-h-[44px] inline-flex items-center px-2 text-[11px] font-bold uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              />
            ))}
          </div>
        )}

        {(copyrightText || !hideBadge) && <div className="pt-4 border-t border-[var(--pc-border)] w-full space-y-2">
          {copyrightText && <p className="text-[10px] text-[var(--pc-muted)] uppercase tracking-[0.3em] font-medium leading-none">
            {copyrightText}
          </p>}
          {!hideBadge && (
            <p className="text-[10px] text-[var(--pc-muted)] tracking-[0.12em]">
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
              >
                Built with PixeoCommerce
              </a>
            </p>
          )}
        </div>}
      </div>
    </footer>
  );
}
