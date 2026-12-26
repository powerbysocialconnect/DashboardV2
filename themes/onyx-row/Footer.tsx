"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { listSocialLinks } from "@/lib/social/links";
import { shownFooterLinks, type FooterLink } from "./footerLinks";
import { useBrandName } from "./Header";
import { field, Icon, OxLink, rows, str, useSection } from "./parts";

export default function OnyxFooter() {
  const { store, categories, footerPages, settings, isPreview, showPlatformBadge } = useStorefront();
  const getStoreLink = useStoreLink();
  const footer = useSection("footer");
  const name = useBrandName(footer.brandName);

  // A live store drops links to deleted categories and unpublished pages.
  const own = shownFooterLinks(rows<FooterLink>(footer.links), {
    isPreview: Boolean(isPreview),
    publishedPageSlugs: settings?.publishedPageSlugs,
    categories,
    planName: store?.current_plan_name,
  });
  const columns = [...new Set(own.map((l) => str(l.column)))];
  // The owner's footer pages that no column already links to.
  const extra = isPreview
    ? []
    : (footerPages ?? []).filter((p) => !own.some((l) => l.url === p.href || l.url === `/${p.slug}` || l.url === `/pages/${p.slug}`));

  const social = listSocialLinks(store?.social_links);
  const year = new Date().getFullYear();
  const legal = str(footer.copyrightText, "© {year} {store name}")
    .replace(/\{year\}/g, String(year))
    .replace(/\{store name\}/g, name);
  const logos = rows<{ image?: string; name?: string }>(footer.paymentLogos).filter((l) => str(l.image) || str(l.name));

  return (
    <footer className="ox-footer" style={footer.style === "boxed" ? { padding: "0 12px" } : undefined}>
      <div className="ox-wrap">
        <div className="ox-footer__top">
          <div className="ox-footer__logo" style={{ "--ox-letters": name.length } as React.CSSProperties} {...field(isPreview, "brandName")}>
            {store?.logo_url ? <img src={store.logo_url} alt={name} /> : name}
          </div>
        </div>
        {str(footer.brandDescription) ? (
          <p className="ox-note" style={{ color: "inherit" }} {...field(isPreview, "brandDescription")}>
            {str(footer.brandDescription)}
          </p>
        ) : null}
        <div className="ox-footer__main">
          <div className="ox-footer__cols">
            {columns.map((column) => (
              <nav key={column} aria-label={column}>
                {column ? <h2>{column}</h2> : null}
                {own
                  .filter((l) => str(l.column) === column)
                  .map((l, i) => (
                    <OxLink key={`${l.label}-${i}`} href={str(l.url)}>
                      {str(l.label)}
                    </OxLink>
                  ))}
              </nav>
            ))}
            {extra.length > 0 ? (
              <nav aria-label={name}>
                {extra.map((page, i) => {
                  const link = resolveNavPageLink(page, getStoreLink);
                  return (
                    <Link key={page.id || i} href={link.href} target={link.openInNewTab ? "_blank" : undefined}>
                      {page.title}
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </div>
          <div className="ox-footer__social">
            {social.map((s) => (
              <a key={s.platform} href={s.href} aria-label={s.platform} target="_blank" rel="noopener noreferrer">
                <Icon name={s.platform} />
              </a>
            ))}
            {social.length === 0 && isPreview
              ? ["instagram", "youtube"].map((platform) => (
                  <a key={platform} aria-label={platform}>
                    <Icon name={platform} />
                  </a>
                ))
              : null}
          </div>
        </div>
        {footer.showPaymentLogos !== false && logos.length > 0 ? (
          <div className="ox-footer__bottom">
            <div className="ox-footer__pay" role="group" aria-label={str(footer.paymentLabel, "Cards accepted")}>
              {logos.map((logo, i) =>
                str(logo.image) ? (
                  <img key={i} src={str(logo.image)} alt={str(logo.name)} width={48} height={30} loading="lazy" />
                ) : (
                  <span key={i} className="ox-footer__payname">{str(logo.name)}</span>
                )
              )}
            </div>
          </div>
        ) : null}
        <div className="ox-footer__legal">
          <span {...field(isPreview, "copyrightText")}>{legal}</span>
          {showPlatformBadge !== false ? <span>Made with PixeoCommerce</span> : null}
        </div>
      </div>
    </footer>
  );
}
