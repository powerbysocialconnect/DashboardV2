"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { listSocialLinks } from "@/lib/social/links";
import { useBrandName } from "./Header";
import { field, Icon, OxLink, rows, str, useSection } from "./parts";

const SAMPLE_SHOP_LINKS = ["Bundles", "Lace wigs"];

type FooterLink = { column?: string; label?: string; url?: string };

export default function OnyxFooter() {
  const { store, headerPages, footerPages, isPreview, showPlatformBadge } = useStorefront();
  const getStoreLink = useStoreLink();
  const footer = useSection("footer");
  const name = useBrandName(footer.brandName);

  // A live store lists a link only when it leads somewhere.
  const pages = [...(headerPages ?? []), ...(footerPages ?? [])];
  const alive = (href: string) =>
    isPreview ||
    href === "/" ||
    href.startsWith("/collections") ||
    href.startsWith("http") ||
    pages.some((p) => p.href === href || (p.slug && `/${p.slug}` === href));
  const own = rows<FooterLink>(footer.links)
    .filter((l) => str(l.label) && str(l.url) && alive(str(l.url)))
    // Until the owner points them somewhere, a live store shows one plain "Shop all" link.
    .map((l) => (!isPreview && SAMPLE_SHOP_LINKS.includes(str(l.label)) && l.url === "/collections/all" ? { ...l, label: "Shop all" } : l))
    .filter((l, i, all) => isPreview || all.findIndex((o) => o.column === l.column && o.label === l.label && o.url === l.url) === i);
  const columns = [...new Set(own.map((l) => str(l.column)))];
  // The owner's footer pages that no column already links to.
  const extra = isPreview
    ? []
    : (footerPages ?? []).filter((p) => !own.some((l) => l.url === p.href || l.url === `/${p.slug}`));

  const social = listSocialLinks(store?.social_links);
  const year = new Date().getFullYear();
  const legal = str(footer.copyrightText, "© {year} {store name}")
    .replace(/\{year\}/g, String(year))
    .replace(/\{store name\}/g, name);
  const logos = rows<{ image?: string; name?: string }>(footer.paymentLogos).filter((l) => str(l.image));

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
              {logos.map((logo, i) => (
                <img key={i} src={str(logo.image)} alt={str(logo.name)} width={48} height={30} loading="lazy" />
              ))}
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
