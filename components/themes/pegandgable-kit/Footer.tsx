"use client";

import React from "react";
import Link from "next/link";
import { CreditCard, Wallet } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { planHasBlog } from "@/lib/blog/plan";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { SocialRow, usePegSocial } from "./Header";

interface FooterLink {
  label: string;
  href: string;
  newTab?: boolean;
}

export default function PegFooter() {
  const s = useKitSection("footer");
  const { store, footerPages = [], isPreview, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  const social = usePegSocial();

  const name = str(s.brandName) || str(store?.name);
  const hidden = s.enabled === false;
  const minimal = hidden || s.style === "minimal";
  const copyright = str(s.copyrightText) || (name ? `© ${name}` : "");
  // Links to the blog only show where the plan has one.
  // The server's flag first: the cart and checkout pages are not sent the plan itself.
  const flag = (settings as Record<string, unknown> | undefined)?.blogOnPlan;
  const blog = typeof flag === "boolean" ? flag : store?.current_plan_name ? planHasBlog(store.current_plan_name) : Boolean(isPreview);
  const links = (value: unknown): FooterLink[] =>
    list(value)
      .filter((row) => str(row.label).trim() && (blog || !/^\/blog(\/|$)/.test(str(row.link).trim())))
      // A link to a page that is not published would be a 404 for visitors.
      .filter((row) => isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs))
      .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink) }))
      .filter((row) => row.href);

  const help = links(s.helpLinks);
  const columns = [
    { key: "shopHeading", heading: str(s.shopHeading), links: links(s.shopLinks) },
    { key: "aboutHeading", heading: str(s.aboutHeading), links: links(s.aboutLinks) },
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
  ].filter((column) => column.links.length > 0);

  // Card and wallet icons only where payments are connected. The theme demo has no account to ask.
  const payments = Boolean(store?.stripe_connected ?? isPreview);

  const email = str(s.email).trim();
  const phone = str(s.phone).trim();
  const address = str(s.address).trim();
  const hours = str(s.hours).trim();

  // A hidden footer still carries the platform line where the plan requires it.
  if (hidden && showPlatformBadge === false) return null;

  return (
    <footer className="kit-footer pg-footer">
      {!minimal ? (
        <div className="kit-wrap">
          <div className="pg-foot-main">
            <div className="pg-foot-brand">
              {name ? (
                <p className="pg-foot-name pc-heading" {...editable(isPreview, "brandName")}>
                  {name}
                </p>
              ) : null}
              {str(s.brandDescription) ? <p {...editable(isPreview, "brandDescription")}>{str(s.brandDescription)}</p> : null}
            </div>
            {columns.map((column) => (
              <nav key={column.key} aria-label={column.heading || undefined} className="pg-foot-col">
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
            {email || phone || address || hours ? (
              <div className="pg-foot-col pg-foot-contact">
                {str(s.contactHeading) ? <h2 {...editable(isPreview, "contactHeading")}>{str(s.contactHeading)}</h2> : null}
                <ul>
                  {address ? <li className="kit-address" {...editable(isPreview, "address")}>{address}</li> : null}
                  {phone ? (
                    <li>
                      <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a>
                    </li>
                  ) : null}
                  {email ? (
                    <li>
                      <a href={`mailto:${email}`}>{email}</a>
                    </li>
                  ) : null}
                  {hours ? <li {...editable(isPreview, "hours")}>{hours}</li> : null}
                </ul>
              </div>
            ) : null}
          </div>
          <div className="pg-foot-row">
            {payments && s.showPayments !== false ? (
              <span className="pg-foot-pay" role="img" aria-label={str(s.paymentsLabel)}>
                <CreditCard aria-hidden="true" />
                <Wallet aria-hidden="true" />
              </span>
            ) : null}
            <SocialRow links={social} className="pg-foot-social" label={str(s.followHeading)} />
          </div>
        </div>
      ) : null}
      <div className="kit-wrap pg-foot-line">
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
