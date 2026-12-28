"use client";

import React from "react";
import Link from "next/link";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { footerLine } from "@/lib/themes/footerLine";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { SocialLinks } from "@/components/themes/shared/SocialLinks";
import { listSocialLinks } from "@/lib/social/links";
import { appendUnlinkedFooterPages, resolveLiveFooterHref, type FooterColumn, type FooterLink } from "./liveStandard";

const SHOP_LINKS = [
  { label: "New arrivals", href: "/collections/all?sort=newest" },
  { label: "All products", href: "/collections/all" },
];

/** Parses "Label | /path" lines typed in the editor. */
function parseLinkLines(raw: unknown): FooterLink[] {
  if (typeof raw !== "string") return [];
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, href] = line.split("|").map((part) => part.trim());
      return { label: label || href || "", href: href || "" };
    })
    .filter((link) => link.label);
}

export default function VeluneFooter() {
  const { store, headerPages = [], footerPages = [], sections, showPlatformBadge, isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const storePages = [...headerPages, ...footerPages];

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = store?.name || footerSection.brandName || "";
  const description = footerLine(footerSection.brandDescription, store?.footer_description);
  const copyrightText =
    footerSection.copyrightText || `© ${new Date().getFullYear()} ${storeName}`;
  const hideBadge = showPlatformBadge === false;
  const footerStyle = footerSection.style || "columns";
  const hasSocials =
    footerSection.showSocialLinks !== false && listSocialLinks(store?.social_links).length > 0;

  const baseColumns: Array<FooterColumn & { sourceIndex?: number }> = Array.isArray(footerSection.linkColumns)
    ? footerSection.linkColumns
        .map((col: any, sourceIndex: number) => {
          const parsed = parseLinkLines(col?.links)
            .map((l) => {
              const resolved = resolveLiveFooterHref(l, Boolean(isPreview), storePages, Boolean(isSiteMode));
              return resolved ? { label: l.label, href: resolved } : null;
            })
            .filter((l): l is FooterLink => Boolean(l));
          return { heading: String(col?.heading ?? ""), sourceIndex, links: parsed };
        })
        .filter((col: FooterColumn) => col.links.length > 0)
    : [];
  const columns = appendUnlinkedFooterPages(baseColumns, footerPages) as Array<FooterColumn & { sourceIndex?: number }>;

  const resolveHref = (href: string) => {
    if (!href) return getStoreLink("/");
    return /^https?:\/\//i.test(href) ? href : getStoreLink(href);
  };

  if (footerStyle === "minimal") {
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-bg)] py-2">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4">
          <Link href={getStoreLink("/")} className="pc-footer-wordmark inline-flex items-center min-h-[44px] min-w-[44px] pc-heading text-lg md:text-xl text-[var(--pc-text)]">
            {storeName}
          </Link>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            {!isSiteMode &&
              SHOP_LINKS.map((item) => (
                <Link
                  key={item.label}
                  href={getStoreLink(item.href)}
                  className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[13px] text-[var(--pc-text)] hover:opacity-70"
                >
                  {item.label}
                </Link>
              ))}
            {footerPages.map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-[13px] text-[var(--pc-text)] hover:opacity-70"
              />
            ))}
            {hasSocials && <SocialLinks links={store?.social_links} className="flex flex-wrap items-center justify-center gap-2" iconClassName="w-4 h-4" />}
            <span className="text-[12px] text-[var(--pc-muted)]">{copyrightText}</span>
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[44px] underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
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
    const visibleColCount = columns.length > 0 ? columns.length : footerPages.length > 0 ? 1 : 0;
    const colsClass =
      visibleColCount === 0
        ? "md:grid-cols-1"
        : visibleColCount === 1
        ? "md:grid-cols-[1.3fr_1fr]"
        : visibleColCount === 2
        ? "md:grid-cols-[1.3fr_repeat(2,1fr)]"
        : visibleColCount === 3
        ? "md:grid-cols-[1.3fr_repeat(3,1fr)]"
        : "md:grid-cols-[1.3fr_repeat(4,1fr)]";
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] py-12 md:py-14">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12">
          <div data-editor-repeater={isPreview ? "linkColumns" : undefined} className={`grid grid-cols-1 ${colsClass} gap-8 md:gap-10 pb-10 border-b border-[var(--pc-border)]`}>
            <div className="space-y-3">
              <Link href={getStoreLink("/")} className="inline-flex items-center min-h-[44px] pc-heading text-xl text-[var(--pc-text)]">
                {store?.logo_url ? (
                  <img src={store.logo_url} alt={storeName} className={STOREFRONT_LOGO_FOOTER_CLASSES} />
                ) : (
                  storeName
                )}
              </Link>
              {description && (
                <p data-editor-field={isPreview ? "brandDescription" : undefined} className="text-sm text-[var(--pc-muted)] max-w-xs leading-relaxed">{description}</p>
              )}
              {hasSocials && (
                <SocialLinks links={store?.social_links} className="flex flex-wrap items-center gap-4 pt-1" iconClassName="w-5 h-5" />
              )}
            </div>
            {columns.length > 0
              ? columns.map((col, idx) => {
                  const editableCol = Boolean(isPreview) && typeof col.sourceIndex === "number";
                  return (
                  <div key={`${col.heading}-${idx}`} data-editor-block={editableCol ? String(col.sourceIndex) : undefined} className="space-y-3">
                    {col.heading && (
                      <h3 data-editor-field={editableCol ? "heading" : undefined} className="pc-heading text-base text-[var(--pc-text)]">{col.heading}</h3>
                    )}
                    <ul className="space-y-1">
                      {col.links.map((link, i) => (
                        <li key={`${link.label}-${i}`}>
                          <Link
                            href={resolveHref(link.href)}
                            className="inline-flex min-h-[44px] md:min-h-0 md:py-1 items-center text-sm text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
                          >
                            {link.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                  );
                })
              : footerPages.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="pc-heading text-base text-[var(--pc-text)]">Links</h3>
                    <ul className="space-y-1">
                      {footerPages.map((page, idx) => (
                        <li key={page.id || `${page.slug}-${idx}`}>
                          <StorefrontNavLink
                            page={page}
                            className="inline-flex min-h-[44px] md:min-h-0 md:py-1 items-center text-sm text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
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
