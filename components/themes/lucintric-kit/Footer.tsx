"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { csv, editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { planHasBlog } from "@/lib/blog/plan";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { listSocialLinks } from "@/lib/social/links";
import { SocialIcon } from "@/components/themes/repvale-kit/icons";

export default function LucintricFooter() {
  const s = useKitSection("footer");
  const { store, footerPages = [], isPreview, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();

  const name = str(s.brandName) || str(store?.name);
  const hidden = s.enabled === false;
  // Links to the blog only show where the plan has one.
  const blog = store?.current_plan_name ? planHasBlog(store.current_plan_name) : Boolean(isPreview);
  const typed = list(s.quickLinks)
    .filter((row) => str(row.label).trim() && (blog || !/^\/blog(\/|$)/.test(str(row.link).trim())))
    // A link to a page that is not published would be a 404 for visitors.
    .filter((row) => isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs))
    .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink), newTab: false }))
    .filter((row) => row.href);
  // With none left to show, the owner's footer menu stands in.
  const links = typed.length
    ? typed
    : footerPages.map((page) => {
        const link = resolveNavPageLink(page, getStoreLink);
        return { label: page.title, href: link.href, newTab: Boolean(link.openInNewTab) };
      });
  const social = listSocialLinks(store?.social_links);
  // Payment names only where payments are connected. The theme demo has no account to ask.
  const badges = Boolean(store?.stripe_connected ?? isPreview) && s.showPayments !== false ? csv(s.paymentBadges) : [];
  const copyright = str(s.copyrightText) || (name ? `© ${name}` : "");
  const address = str(s.address).trim();

  // A hidden footer still carries the platform line where the plan requires it.
  if (hidden && showPlatformBadge === false) return null;

  return (
    <footer className="kit-footer lc-footer">
      {!hidden ? (
        <>
          <div className="lc-wrap lc-foot-main">
            <div className="lc-foot-brand">
              {name ? (
                <p className="lc-foot-name" {...editable(isPreview, "brandName")}>
                  {name}
                </p>
              ) : null}
              {str(s.brandDescription) ? <p {...editable(isPreview, "brandDescription")}>{str(s.brandDescription)}</p> : null}
              {address ? <p {...editable(isPreview, "address")}>{address}</p> : null}
              {social.length > 0 ? (
                <ul className="lc-social">
                  {social.map((l) => (
                    <li key={l.platform}>
                      <a href={l.href} target="_blank" rel="noopener noreferrer" aria-label={l.label}>
                        <SocialIcon platform={l.platform} label={l.label} />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            {links.length > 0 ? (
              <nav className="lc-quick-links" aria-label={str(s.linksHeading) || undefined}>
                {str(s.linksHeading) ? <h2 {...editable(isPreview, "linksHeading")}>{str(s.linksHeading)}</h2> : null}
                <ul>
                  {links.map((link, i) => (
                    <li key={`${link.label}-${i}`}>
                      <Link href={link.href} {...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>
          {badges.length > 0 ? (
            <div className="lc-wrap">
              <div className="lc-foot-pay">
                <ul className="lc-chips">
                  {badges.map((badge) => (
                    <li key={badge}>{badge}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
      <div className="lc-wrap lc-foot-line">
        {hidden ? <span /> : <small {...editable(isPreview, "copyrightText")}>{copyright}</small>}
        {showPlatformBadge !== false ? (
          <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
            Built with PixeoCommerce
          </a>
        ) : null}
      </div>
    </footer>
  );
}
