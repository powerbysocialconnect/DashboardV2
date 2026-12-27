"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { listSocialLinks } from "@/lib/social/links";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";

export default function OverprintFooter() {
  const s = useKitSection("footer");
  const { store, isPreview, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();

  const brandName = str(s.brandName).trim() || str(store?.name) || "DEAD REGISTER";
  const hidden = s.enabled === false;
  const social = listSocialLinks(store?.social_links);
  const copyright = str(s.copyrightText) || `© ${new Date().getFullYear()} ${brandName}`;
  const isDefaultDemoLogo = !store?.logo_url && brandName.toUpperCase() === "DEAD REGISTER";

  const filterLinks = (raw: unknown) =>
    list(raw)
      .filter((row) => str(row.label).trim())
      .filter((row) => isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs))
      .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink) }))
      .filter((row) => row.href);

  const shopLinks = filterLinks(s.shopLinks);
  const helpLinks = filterLinks(s.helpLinks);

  if (hidden && showPlatformBadge === false) return null;

  return (
    <footer className="op-footer" data-editor-section={isPreview ? "footer" : undefined}>
      <picture className="op-footer-art" aria-hidden="true">
        <source media="(max-width: 767px)" srcSet="/themes/overprint/footer/footer-art-390.svg" />
        <img src="/themes/overprint/footer/footer-art-1440.svg" alt="" loading="lazy" />
      </picture>
      <div className="op-wrap op-footer-inner">
        {!hidden ? (
          <div className="op-footer-top">
            <div className="op-footer-brand">
              <Link href={getStoreLink("/")} aria-label={`${brandName} home`}>
                {store?.logo_url ? (
                  <img src={store.logo_url} alt={brandName} />
                ) : isDefaultDemoLogo ? (
                  <img src="/themes/overprint/logo/dead-register-stacked-paper.svg" alt={brandName} width={226} height={112} />
                ) : (
                  <span className="op-footer-wordmark" {...editable(isPreview, "brandName")}>
                    {brandName}
                  </span>
                )}
              </Link>
            </div>

            <div className="op-footer-cols">
              {shopLinks.length > 0 ? (
                <div className="op-footer-col">
                  <h3 className="op-footer-kicker">Shop</h3>
                  <ul>
                    {shopLinks.map((l, i) => (
                      <li key={`${l.label}-${i}`}>
                        <Link href={l.href}>{l.label}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {helpLinks.length > 0 ? (
                <div className="op-footer-col">
                  <h3 className="op-footer-kicker">Help</h3>
                  <ul>
                    {helpLinks.map((l, i) => (
                      <li key={`${l.label}-${i}`}>
                        <Link href={l.href}>{l.label}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            {social.length > 0 ? (
              <div className="op-footer-social">
                {social.map((entry) => (
                  <a key={entry.platform} className="op-social-link" {...socialLinkProps(entry.platform, entry.label, entry.href)}>
                    <SocialIcon platform={entry.platform} />
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="op-footer-bottom">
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
