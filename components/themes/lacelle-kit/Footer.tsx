"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { InstagramIcon, YoutubeIcon } from "./icons";
import { kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { listSocialLinks } from "@/lib/social/links";
import { planHasBlog } from "@/lib/blog/plan";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";

const SAMPLE_SHOP_LINKS = ["/collections/bundles", "/collections/wigs"];

function isMissingCategoryLink(link: unknown, categories: any[]): boolean {
  if (typeof link !== "string") return false;
  const raw = link.trim().split(/[?#]/)[0];
  const m = /^\/collections\/([^/]+)\/?$/i.exec(raw);
  if (!m) return false;
  const slug = m[1].toLowerCase();
  if (slug === "all") return false;
  if (!Array.isArray(categories)) return false;
  return !categories.some((c) => String(c?.slug || "").toLowerCase() === slug);
}

export default function Footer() {
  const f = useKitSection("footer");
  const { store, categories = [], footerPages = [], isPreview, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();

  const hidden = f.enabled === false;
  if (hidden && showPlatformBadge === false) return null;

  const year = String(new Date().getFullYear());
  const storeName = str(store?.name).trim();
  const rawCopyright = str(f.copyrightText).trim();
  const copyright = rawCopyright
    ? rawCopyright.replaceAll("{year}", year).replaceAll("{store name}", storeName).trim()
    : "";

  const blogAllowed = store?.current_plan_name ? planHasBlog(store.current_plan_name) : Boolean(isPreview);

  const rawColumns = [
    { id: "col1", heading: str(f.col1Heading).trim(), links: list(f.col1Links) },
    { id: "col2", heading: str(f.col2Heading).trim(), links: list(f.col2Links) },
    { id: "col3", heading: str(f.col3Heading).trim(), links: list(f.col3Links) },
  ];

  const columns = rawColumns
    .map((col) => {
      const visibleLinks = col.links
        .filter((row) => str(row.label).trim())
        // Until the owner changes them, the two sample shop links are one plain "Shop all" on a live store.
        .map((row) =>
          !isPreview && str(row.label).trim() === "Shop all" && SAMPLE_SHOP_LINKS.includes(str(row.link).trim())
            ? { ...row, link: "/collections/all" }
            : row
        )
        .filter((row, i, all) => isPreview || all.findIndex((o) => o.label === row.label && o.link === row.link) === i)
        .filter((row) => blogAllowed || !/^\/blog(\/|$)/i.test(str(row.link).trim()))
        .filter((row) => isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs))
        .filter((row) => isPreview || !isMissingCategoryLink(row.link, categories))
        .map((row) => ({ label: str(row.label).trim(), href: kitHref(row.link, getStoreLink) }))
        .filter((row) => Boolean(row.href));
      return { ...col, links: visibleLinks };
    });
  // The owner's footer pages that no column links to yet join the last column.
  if (!isPreview) {
    const linked = new Set(columns.flatMap((col) => col.links.map((row) => row.href)));
    for (const page of footerPages) {
      const { href } = resolveNavPageLink(page, getStoreLink);
      if (page.title && href && !linked.has(href)) columns[2].links.push({ label: page.title, href });
    }
  }
  const shownColumns = columns.filter((col) => col.links.length > 0);

  const realSocial = listSocialLinks(store?.social_links);
  const showSampleSocial = Boolean(isPreview) && realSocial.length === 0;
  const showSocial = f.showSocial !== false && (realSocial.length > 0 || showSampleSocial);
  const paymentLogos = list(f.paymentLogos).filter((p) => str(p.logoImage).trim() || str(p.logoName).trim());
  const paymentLabel = str(f.paymentLabel).trim() || "Cards accepted";

  return (
    <EditorSectionMarker sectionId={String(f.id || "footer")} isPreview={Boolean(isPreview)} section={f}>
      <footer className="lc-footer">
        <div className="lc-ft-inner">
          {!hidden ? (
            <>
              <div className="lc-ft-top" data-rows={shownColumns.length === 0 && !showSocial ? "none" : shownColumns.length < 2 ? "short" : undefined}>
                {shownColumns.map((col) => (
                  <div key={col.id} className="lc-ft-col">
                    {col.heading ? <h2 className="lc-ft-h">{col.heading}</h2> : null}
                    <ul>
                      {col.links.map((row, idx) => {
                        const external = /^https?:\/\//i.test(row.href);
                        return (
                          <li key={`${col.id}-${idx}`}>
                            {external ? (
                              <a href={row.href} target="_blank" rel="noopener noreferrer">
                                {row.label}
                              </a>
                            ) : (
                              <Link href={row.href}>{row.label}</Link>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}

                {showSocial ? (
                  <div className="lc-ft-social">
                    {realSocial.length > 0 ? (
                      realSocial.map(({ platform, label, href }) => (
                        <a key={platform} {...socialLinkProps(platform, label, href)} className="lc-icon-btn">
                          <SocialIcon platform={platform} className="w-5 h-5" />
                        </a>
                      ))
                    ) : (
                      <>
                        <span className="lc-icon-btn" aria-label="Instagram (preview sample)" title="Instagram (preview sample)">
                          <InstagramIcon size={22} />
                        </span>
                        <span className="lc-icon-btn" aria-label="YouTube (preview sample)" title="YouTube (preview sample)">
                          <YoutubeIcon size={22} />
                        </span>
                      </>
                    )}
                  </div>
                ) : null}
              </div>

              <div className="lc-ft-bottom">
                <div>
                  {copyright ? <p className="lc-copy">{copyright}</p> : null}
                  {showPlatformBadge !== false ? (
                    <p className="lc-copy lc-ft-badge">
                      <a
                        href="https://www.pixeocommerce.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" }}
                      >
                        Built with PixeoCommerce
                      </a>
                    </p>
                  ) : null}
                </div>
                {f.showPaymentIcons !== false && paymentLogos.length > 0 ? (
                  <ul className="lc-pay" aria-label={paymentLabel}>
                    {paymentLogos.map((logo, idx) => (
                      <li key={`${str(logo.logoImage)}-${idx}`}>
                        {str(logo.logoImage).trim() ? (
                          <img
                            src={str(logo.logoImage)}
                            alt={str(logo.logoName)}
                            width={48}
                            height={30}
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <span className="lc-pay-name">{str(logo.logoName)}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </>
          ) : (
            <div className="lc-ft-bottom">
              <p className="lc-copy lc-ft-badge">
                <a
                  href="https://www.pixeocommerce.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" }}
                >
                  Built with PixeoCommerce
                </a>
              </p>
            </div>
          )}
        </div>
      </footer>
    </EditorSectionMarker>
  );
}
