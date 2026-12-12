"use client";

import React from "react";
import Link from "next/link";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { SocialLinks } from "@/components/themes/shared/SocialLinks";
import { appendUnlinkedFooterPages, hasSaleProduct, liveFooterColumns, liveText } from "./liveStandard";
import { MORROWFEN_FOOTER_TAGLINES } from "./sample";

interface FooterLink {
  label: string;
  href: string;
}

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

export default function MorrowFenFooter() {
  const { store, products, categories, headerPages, footerPages, sections, showPlatformBadge, currency, isPreview, isSiteMode } =
    useStorefront();
  const getStoreLink = useStoreLink();

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = store?.name || footerSection.brandName || "";
  const description: string =
    liveText(footerSection.brandDescription, MORROWFEN_FOOTER_TAGLINES, Boolean(isPreview)) || store?.footer_description || "";
  const copyrightText = footerSection.copyrightText || `© ${new Date().getFullYear()} ${storeName}`;
  const hideBadge = showPlatformBadge === false;
  const footerStyle = footerSection.style === "minimal" ? "minimal" : "columns";
  // Live stores only keep links that open something real (see liveStandard.ts), and every
  // published footer page appears even when no sample label matches it.
  const columns: { heading: string; sourceIndex?: number; links: FooterLink[] }[] = appendUnlinkedFooterPages(
    liveFooterColumns<{ heading: string; sourceIndex?: number; links: FooterLink[] }>(
      Array.isArray(footerSection.linkColumns)
        ? footerSection.linkColumns
            .map((col: any, sourceIndex: number) => ({
              heading: String(col?.heading ?? ""),
              sourceIndex,
              links: parseLinkLines(col?.links),
            }))
            .filter((col: { heading: string; links: FooterLink[] }) => col.heading || col.links.length > 0)
        : [],
      [...(footerPages ?? []), ...(headerPages ?? [])],
      Boolean(isPreview),
      {
        isSiteMode: Boolean(isSiteMode),
        categorySlugs: (categories ?? []).map((c: any) => String(c?.slug ?? "")).filter(Boolean),
        hasSale: hasSaleProduct(products),
      }
    ),
    footerPages
  ) as { heading: string; sourceIndex?: number; links: FooterLink[] }[];
  const sideCols = columns.length > 0 ? columns.length : footerPages.length > 0 ? 1 : 0;
  const gridCols = ["md:grid-cols-1", "md:grid-cols-[1.3fr_1fr]", "md:grid-cols-[1.3fr_repeat(2,1fr)]", "md:grid-cols-[1.3fr_repeat(3,1fr)]"][Math.min(sideCols, 3)];

  const resolveHref = (href: string) => {
    if (!href) return getStoreLink("/");
    return /^https?:\/\//i.test(href) ? href : getStoreLink(href);
  };

  const badge = !hideBadge && (
    <a
      href="https://www.pixeocommerce.com"
      target="_blank"
      rel="noopener noreferrer"
      className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-[44px] after:-translate-y-1/2 after:content-[''] underline underline-offset-2 text-[12px] text-[var(--pc-text)] hover:opacity-70 transition-opacity"
    >
      Built with PixeoCommerce
    </a>
  );

  if (footerStyle === "minimal") {
    return (
      <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] py-10">
        <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-4 px-4 sm:flex-row md:px-8 lg:px-12">
          <Link href={getStoreLink("/")} className="pc-heading text-xl text-[var(--pc-text)]">
            {storeName}
          </Link>
          <div className="flex flex-wrap items-center justify-center gap-6">
            {footerPages.map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                className="inline-flex min-h-11 items-center text-sm text-[var(--pc-text)] hover:opacity-70"
              />
            ))}
            <span className="text-xs text-[var(--pc-muted)]">{copyrightText}</span>
            {badge}
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="bg-[var(--pc-surface)] pb-8 pt-12 md:pt-14">
      <div className="mx-auto max-w-[1600px] px-4 md:px-8 lg:px-12">
        <div data-editor-repeater={isPreview ? "linkColumns" : undefined} className={`grid grid-cols-1 gap-10 ${gridCols}`}>
          <div className="space-y-3">
            <Link href={getStoreLink("/")} className="inline-block">
              {store?.logo_url ? (
                <img src={store.logo_url} alt={storeName} className={STOREFRONT_LOGO_FOOTER_CLASSES} />
              ) : (
                <span className="pc-heading text-xl text-[var(--pc-text)]">{storeName}</span>
              )}
            </Link>
            {description && (
              <p data-editor-field={isPreview ? "brandDescription" : undefined} className="whitespace-pre-line text-sm leading-relaxed text-[var(--pc-text)]">{description}</p>
            )}
            {footerSection.showSocialLinks !== false && <SocialLinks links={store?.social_links} />}
          </div>

          {columns.length > 0
            ? columns.map((col, idx) => {
                const editableCol = Boolean(isPreview) && typeof col.sourceIndex === "number";
                return (
                <div key={`${col.heading}-${idx}`} data-editor-block={editableCol ? String(col.sourceIndex) : undefined} className="space-y-3">
                  {col.heading && <h3 data-editor-field={editableCol ? "heading" : undefined} className="pc-heading text-xl text-[var(--pc-text)]">{col.heading}</h3>}
                  <ul className="space-y-1">
                    {col.links.map((link, i) => (
                      <li key={`${link.label}-${i}`}>
                        <Link
                          href={resolveHref(link.href)}
                          className="inline-flex min-h-11 items-center text-sm text-[var(--pc-text)] hover:opacity-70 md:min-h-0 md:py-1"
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
                  <ul className="space-y-1">
                    {footerPages.map((page, idx) => (
                      <li key={page.id || `${page.slug}-${idx}`}>
                        <StorefrontNavLink
                          page={page}
                          className="inline-flex min-h-11 items-center text-sm text-[var(--pc-text)] hover:opacity-70 md:min-h-0 md:py-1"
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
        </div>
        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[color-mix(in_srgb,var(--pc-text)_15%,transparent)] pt-5 sm:flex-row">
          <p className="text-xs text-[var(--pc-text)]">
            {copyrightText}
            {currency ? ` · ${currency}` : ""}
          </p>
          {badge}
        </div>
      </div>
    </footer>
  );
}
