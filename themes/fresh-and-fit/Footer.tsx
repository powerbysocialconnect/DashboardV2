"use client";

/** Social words, page links, copyright, accepted cards and the platform line. */
import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { SectionColourScope } from "@/components/themes/shared/SectionColourScope";
import { socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { listSocialLinks } from "@/lib/social/links";
import { planHasBlog } from "@/lib/blog/plan";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";

const CARDS = [
  { file: "visa", name: "Visa" },
  { file: "mastercard", name: "Mastercard" },
  { file: "americanexpress", name: "American Express" },
] as const;

/** Card marks, only where card payments can really be taken. Also shown in the cart. */
export function PaymentCards() {
  const s = useKitSection("footer");
  const { store, isPreview } = useStorefront();
  const shown = { visa: s.showVisa, mastercard: s.showMastercard, americanexpress: s.showAmex };
  const cards = CARDS.filter((card) => shown[card.file] !== false);
  if (s.showPayments === false || !(store?.stripe_connected ?? isPreview) || cards.length === 0) return null;

  return (
    // Spans, not a list: the cart shows this inside a paragraph.
    <span className="payments" role="list" aria-label={str(s.paymentsLabel)}>
      {cards.map((card) => (
        <span role="listitem" key={card.file}>
          <img src={`/themes/fresh-and-fit/payments/${card.file}.svg`} width={29} height={22} alt={card.name} />
        </span>
      ))}
    </span>
  );
}

export default function Footer() {
  const s = useKitSection("footer");
  const { store, footerPages = [], isPreview, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();

  const name = str(s.brandName) || str(store?.name);
  const hidden = s.enabled === false;
  const copyright = str(s.copyrightText) || (name ? `Copyright © ${new Date().getFullYear()}, ${name}.` : "");
  // Links to the blog only show where the plan has one.
  const blog = store?.current_plan_name ? planHasBlog(store.current_plan_name) : Boolean(isPreview);

  const typed = list(s.links)
    .filter((row) => str(row.label).trim() && (blog || !/^\/blog(\/|$)/.test(str(row.link).trim())))
    // A link to a page that is not published would be a 404 for visitors.
    .filter((row) => isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs))
    .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink), newTab: false }))
    .filter((row) => row.href);
  // With no links typed, the pages from the owner's footer menu show.
  const links = list(s.links).length
    ? typed
    : footerPages.map((page: any) => {
        const link = resolveNavPageLink(page, getStoreLink);
        return { label: String(page.title), href: link.href, newTab: link.openInNewTab };
      });
  const social = listSocialLinks(store?.social_links);

  // A hidden footer still carries the platform line where the plan requires it.
  if (hidden && showPlatformBadge === false) return null;

  return (
    <SectionColourScope section={s}>
      <footer className="frame ff-footer">
        <div className="rule">
          {!hidden ? (
            <>
              {social.length || links.length ? (
                <nav aria-label={str(s.navLabel)}>
                  <ul>
                    {social.map(({ platform, label, href }) => (
                      <li key={platform}>
                        <a className="social" {...socialLinkProps(platform, label, href)}>
                          {label}
                        </a>
                      </li>
                    ))}
                    {links.map((row, i) => (
                      <li key={`${row.label}-${i}`}>
                        <Link href={row.href} {...(row.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                          {row.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}
              <p {...editable(isPreview, "copyrightText")}>{copyright}</p>
              <PaymentCards />
            </>
          ) : null}
          {showPlatformBadge !== false ? (
            <p className="credit">
              <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
                Made with PixeoCommerce
              </a>
            </p>
          ) : null}
        </div>
      </footer>
    </SectionColourScope>
  );
}
