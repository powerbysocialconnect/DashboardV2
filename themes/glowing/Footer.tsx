"use client";

import React from "react";
import Link from "next/link";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { footerLine } from "@/lib/themes/footerLine";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { SocialLinks } from "@/components/themes/shared/SocialLinks";
import { appendUnlinkedFooterPages, hasSaleProduct, liveFooterColumns } from "./liveStandard";

export default function GlowingFooter() {
  const { store, products, categories, headerPages, footerPages, sections, showPlatformBadge, isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = store?.name || footerSection.brandName || "";
  const description = footerLine(footerSection.brandDescription, store?.footer_description);
  const copyrightText =
    footerSection.copyrightText || `© ${new Date().getFullYear()} ${storeName}`;
  const hideBadge = showPlatformBadge === false;
  const footerStyle = footerSection.style || "full";

  if (footerStyle === "minimal") {
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] py-10">
        <div className="max-w-7xl mx-auto px-4 md:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-y-4 gap-x-5">
            <Link href={getStoreLink("/")} className="min-h-[44px] inline-flex items-center pc-heading text-sm tracking-[0.2em] uppercase text-[var(--pc-text)]">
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
                className="min-h-[44px] inline-flex items-center px-2 text-xs uppercase tracking-[0.18em] text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
              />
            ))}
            <span className="text-[11px] uppercase tracking-[0.2em] text-[var(--pc-muted)]">
              {copyrightText}
            </span>
          </div>
        </div>
      </footer>
    );
  }

  const parseLinks = (raw?: string) =>
    (raw || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [label, href] = line.split("|").map((p) => p.trim());
        return { label: label || href || "", href: href || "/" };
      })
      .filter((l) => l.label);
  // Live stores only keep links that open something real (see liveStandard.ts), and every
  // published footer page appears even when no sample label matches it.
  const linkColumns = appendUnlinkedFooterPages(
    liveFooterColumns<{ title?: string; sourceIndex?: number; links: { label: string; href: string }[] }>(
      (Array.isArray(footerSection.linkColumns) ? footerSection.linkColumns : []).map(
        (col: { title?: string; links?: string }, sourceIndex: number) => ({
          title: col.title,
          sourceIndex,
          links: parseLinks(col.links),
        })
      ),
      [...(footerPages ?? []), ...(headerPages ?? [])],
      Boolean(isPreview),
      {
        isSiteMode: Boolean(isSiteMode),
        categorySlugs: (categories ?? []).map((c: any) => String(c?.slug ?? "")).filter(Boolean),
        hasSale: hasSaleProduct(products),
      }
    ),
    footerPages
  ) as Array<{ title?: string; sourceIndex?: number; links: { label: string; href: string }[] }>;
  const colCount = Math.min(linkColumns.length + 1, 4);
  const gridCols = colCount >= 4 ? "md:grid-cols-4" : colCount === 3 ? "md:grid-cols-3" : "md:grid-cols-2";

  if (footerStyle === "columns" && linkColumns.length > 0) {
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] pt-10 pb-8">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12">
          <div data-editor-repeater={isPreview ? "linkColumns" : undefined} className={`grid grid-cols-2 ${gridCols} gap-8 pb-8`}>
            <div className="col-span-2 space-y-3 md:col-span-1">
              <Link href={getStoreLink("/")} className="pc-heading text-base tracking-[0.18em] uppercase text-[var(--pc-text)] inline-block">
                {storeName}
              </Link>
              {description && (
                <p data-editor-field={isPreview ? "brandDescription" : undefined} className="text-xs text-[var(--pc-muted)] max-w-xs leading-relaxed">{description}</p>
              )}
            </div>
            {linkColumns.map((col, i) => {
              const editableCol = Boolean(isPreview) && typeof col.sourceIndex === "number";
              return (
              <div key={i} data-editor-block={editableCol ? String(col.sourceIndex) : undefined} className="space-y-3">
                {col.title && <p data-editor-field={editableCol ? "title" : undefined} className="pc-heading text-base text-[var(--pc-text)]">{col.title}</p>}
                <ul className="flex flex-col gap-3">
                  {col.links.map((l, j) => (
                    <li key={j}>
                      <Link
                        href={l.href.startsWith("http") ? l.href : getStoreLink(l.href)}
                        className="inline-block py-1 text-xs text-[var(--pc-text)] hover:opacity-60"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              );
            })}
          </div>
          {footerSection.showSocialLinks !== false && <SocialLinks links={store?.social_links} />}
          <div className="pt-6 border-t border-[var(--pc-border)] flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-[11px] uppercase tracking-[0.25em] text-[var(--pc-muted)]">{copyrightText}</p>
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-[44px] after:-translate-y-1/2 after:content-[''] underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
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
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] py-16">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className={`grid grid-cols-1 ${footerPages.length > 0 ? "md:grid-cols-3" : "md:grid-cols-2"} gap-10 pb-10 border-b border-[var(--pc-border)]`}>
            <div className="space-y-3">
              <Link href={getStoreLink("/")} className="min-h-[44px] inline-flex items-center pc-heading text-lg tracking-[0.2em] uppercase text-[var(--pc-text)]">
                {storeName}
              </Link>
              {description && (
                <p data-editor-field={isPreview ? "brandDescription" : undefined} className="text-sm text-[var(--pc-muted)] max-w-xs leading-relaxed">{description}</p>
              )}
            </div>
            <div className={footerPages.length > 0 ? "space-y-3" : "hidden"}>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--pc-text)]">Links</p>
              <div className="flex flex-col gap-1">
                {footerPages.map((page, idx) => (
                  <StorefrontNavLink
                    key={page.id || `${page.slug}-${idx}`}
                    page={page}
                    className="min-h-[44px] inline-flex items-center text-xs uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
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
    <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] py-16">
      <div className="max-w-4xl mx-auto px-4 text-center space-y-6">
        <div className="flex justify-center">
          <Link href={getStoreLink("/")} className="min-h-[44px] inline-flex items-center">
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
                className="min-h-[44px] inline-flex items-center px-2 text-xs uppercase tracking-[0.18em] text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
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
                className="min-h-[44px] inline-flex items-center underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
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
