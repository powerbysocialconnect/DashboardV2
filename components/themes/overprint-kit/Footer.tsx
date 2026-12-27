"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { listSocialLinks } from "@/lib/social/links";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import Icon from "./icons";
import BrandMark from "./logo";

export default function OverprintFooter() {
  const s = useKitSection("footer");
  const { store, isPreview, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();

  const brandName = str(s.brandName).trim() || str(store?.name) || "Dead Register";
  const hidden = s.enabled === false;
  if (hidden && showPlatformBadge === false) return null;

  const social = listSocialLinks(store?.social_links);
  const copyright = str(s.copyrightText) || `© ${new Date().getFullYear()} ${brandName}`;
  const links = (raw: unknown) =>
    list(raw)
      .filter((row) => str(row.label).trim() && (isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs)))
      .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink) }))
      .filter((row) => row.href);
  const columns = [
    { key: "shopHeading", heading: str(s.shopHeading, "Shop"), rows: links(s.shopLinks) },
    { key: "helpHeading", heading: str(s.helpHeading, "Help"), rows: links(s.helpLinks) },
  ].filter((column) => column.rows.length > 0);

  return (
    <footer className="op-site-footer" data-editor-section={isPreview ? "footer" : undefined}>
      <picture className="op-site-footer__art" aria-hidden="true">
        <source media="(max-width: 767px)" srcSet="/themes/overprint/footer/footer-art-390.svg" />
        <img src="/themes/overprint/footer/footer-art-1440.svg" alt="" loading="lazy" />
      </picture>
      <div className="op-wrap op-site-footer__inner">
        {!hidden ? (
          <div className="op-site-footer__top">
            <div className="op-site-footer__brand">
              <Link href={getStoreLink("/")} aria-label={`${brandName} home`}>
                <BrandMark store={store} brandName={brandName} ink="paper" width={226} height={112} textClassName="op-footer-wordmark" textProps={editable(isPreview, "brandName")} />
              </Link>
            </div>
            <div className="op-site-footer__cols">
              {columns.map((column) => (
                <div key={column.key} className="op-site-footer__col">
                  <h3 className="op-site-footer__kicker" {...editable(isPreview, column.key)}>
                    {column.heading}
                  </h3>
                  <ul>
                    {column.rows.map((row, i) => (
                      <li key={`${row.label}-${i}`}>
                        <Link href={row.href}>{row.label}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {social.length > 0 ? (
              <div className="op-site-footer__social">
                {social.map((entry) => (
                  <a key={entry.platform} className="op-social-link" {...socialLinkProps(entry.platform, entry.label, entry.href)}>
                    {entry.platform === "instagram" ? <Icon name="instagram" /> : entry.platform === "youtube" ? <Icon name="video" /> : <SocialIcon platform={entry.platform} />}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="op-site-footer__bottom">
          <span {...editable(isPreview, "copyrightText")}>{copyright}</span>
          {showPlatformBadge !== false ? (
            <a href="https://pixeocommerce.com" target="_blank" rel="noopener noreferrer">
              Made with PixeoCommerce
            </a>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
