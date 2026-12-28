"use client";

import React from "react";
import Link from "next/link";
import { CreditCard, Wallet } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { planHasBlog } from "@/lib/blog/plan";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { useHasSale } from "@/lib/storefront/useHasSale";
import { isOnSale } from "@/themes/beauty-klub/homeAnchors";
import { hasSaleLink, liveSaleLinks } from "@/lib/menus/saleLinks";
import { SocialRow, useRepvaleSocial } from "./Header";

interface FooterLink {
  label: string;
  href: string;
  newTab?: boolean;
}

export default function RepvaleFooter() {
  const s = useKitSection("footer");
  const header = useKitSection("header");
  const { store, products = [], footerPages = [], isPreview, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  const social = useRepvaleSocial(header.pinterestLink);

  const name = str(s.brandName) || str(store?.name);
  const hidden = s.enabled === false;
  const minimal = hidden || s.style === "minimal";
  const copyright = str(s.copyrightText) || (name ? `© ${name}` : "");
  // A Sale link only shows while something is really reduced. The whole catalogue decides; if it
  // cannot be asked, the products on this page do.
  const asksSale = !isPreview && [s.shopLinks, s.helpLinks, s.aboutLinks].some((rows) => hasSaleLink(list(rows)));
  const askedSale = useHasSale(str(store?.subdomain), !asksSale);
  const hasSale = askedSale === null ? products.some((product) => isOnSale(product)) : askedSale === true;
  // Links to the blog only show where the plan has one.
  const blog = store?.current_plan_name ? planHasBlog(store.current_plan_name) : Boolean(isPreview);
  const links = (value: unknown): FooterLink[] =>
    (isPreview ? list(value) : liveSaleLinks(list(value), hasSale))
      .filter((row) => str(row.label).trim() && (blog || !/^\/blog(\/|$)/.test(str(row.link).trim())))
      // A link to a page that is not published would be a 404 for visitors.
      .filter((row) => isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs))
      .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink) }))
      .filter((row) => row.href);

  const help = links(s.helpLinks);
  const columns = [
    { key: "shopHeading", heading: str(s.shopHeading), links: links(s.shopLinks) },
    {
      key: "linksHeading",
      heading: str(s.linksHeading),
      // With no links typed here, the pages from the owner's footer menu show.
      links: help.length
        ? help
        : footerPages.map((page): FooterLink => {
            const link = resolveNavPageLink(page, getStoreLink);
            return { label: page.title, href: link.href, newTab: link.openInNewTab };
          }),
    },
    { key: "aboutHeading", heading: str(s.aboutHeading), links: links(s.aboutLinks) },
  ].filter((column) => column.links.length > 0);

  // Card and wallet icons only where payments are connected. The theme demo has no account to ask.
  const payments = Boolean(store?.stripe_connected ?? isPreview);

  const email = str(s.email).trim();
  const phone = str(s.phone).trim();
  const address = str(s.address).trim();

  // A hidden footer still carries the platform line where the plan requires it.
  if (hidden && showPlatformBadge === false) return null;

  return (
    <footer className="kit-footer rv-footer">
      {!minimal ? (
        <div className="kit-wrap">
          <div className="rv-foot-main">
            <div className="rv-foot-brand">
              {name ? (
                <p className="rv-foot-name pc-heading" {...editable(isPreview, "brandName")}>
                  {name}
                </p>
              ) : null}
              {str(s.brandDescription) ? <p {...editable(isPreview, "brandDescription")}>{str(s.brandDescription)}</p> : null}
              {email || phone || address ? (
                <ul className="rv-foot-contact" aria-label={str(s.contactHeading) || undefined}>
                  {email ? (
                    <li>
                      <a href={`mailto:${email}`}>{email}</a>
                    </li>
                  ) : null}
                  {phone ? (
                    <li>
                      <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a>
                    </li>
                  ) : null}
                  {address ? <li className="kit-address">{address}</li> : null}
                </ul>
              ) : null}
            </div>
            {columns.map((column) => (
              <nav key={column.key} aria-label={column.heading || undefined} className="rv-foot-col">
                {column.heading ? <h2 {...editable(isPreview, column.key)}>{column.heading}</h2> : null}
                <ul>
                  {column.links.map((link, i) => (
                    <li key={`${link.label}-${i}`}>
                      <Link href={link.href} {...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
          <div className="rv-foot-row">
            <SocialRow links={social} className="rv-foot-social" label={str(s.followHeading)} />
            {payments && s.showPayments !== false ? (
              <span className="rv-foot-pay" role="img" aria-label={str(s.paymentsLabel)}>
                <CreditCard aria-hidden="true" />
                <Wallet aria-hidden="true" />
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="kit-wrap rv-foot-line">
        {hidden ? <span /> : <span {...editable(isPreview, "copyrightText")}>{copyright}</span>}
        {showPlatformBadge !== false ? (
          <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
            Built with PixeoCommerce
          </a>
        ) : null}
      </div>
    </footer>
  );
}
