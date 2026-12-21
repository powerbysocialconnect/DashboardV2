"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { listSocialLinks } from "@/lib/social/links";
import { socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { searchCategoryLinks } from "@/lib/storefront/searchItems";
import { Icon } from "./icons";

const COLUMNS = [1, 2, 3, 4] as const;

export default function SheLikeFooter() {
  const s = useKitSection("footer");
  const { store, isPreview, showPlatformBadge, settings, categories, products } = useStorefront();
  const getStoreLink = useStoreLink();
  const [open, setOpen] = useState<number | null>(null);

  const name = str(s.brandName) || str(store?.name);
  const hidden = s.enabled === false;
  const social = listSocialLinks(store?.social_links);
  const copyright = str(s.copyrightText) || (name ? `© ${name}` : "");
  const region = str(s.region).trim();

  const titles = [s.col1Title, s.col2Title, s.col3Title, s.col4Title];
  const linkRows = [s.col1Links, s.col2Links, s.col3Links];
  const columns = COLUMNS.map((n) => {
    const title = str(titles[n - 1]).trim();
    const isSocial = n === 4 && s.socialColumn !== false;
    const links = isSocial
      ? social.map((l) => ({ label: l.label, href: l.href, external: true, props: socialLinkProps(l.platform, l.label, l.href) }))
      : (n === 1 && list(linkRows[0]).filter((row) => str(row.label).trim()).length === 0
          ? searchCategoryLinks(categories, products, (path) => path, 8).map((c) => ({ label: c.name, link: c.href }))
          : list(linkRows[n - 1])
        )
          .filter((row) => str(row.label).trim())
          // A link to a page that is not published would be a 404 for visitors.
          .filter((row) => isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs))
          .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink), external: false, props: null }))
          .filter((row) => row.href);
    return { n, title, links, isSocial };
  }).filter((col) => col.title && col.links.length > 0);

  // A hidden footer still carries the platform line where the plan requires it.
  if (hidden && showPlatformBadge === false) return null;

  return (
    <footer className="ft" data-editor-section={isPreview ? "footer" : undefined}>
      {!hidden ? (
        <>
          <div className="ft__top">
            <Link className="wm" href={getStoreLink("/")}>
              <span {...editable(isPreview, "brandName")}>{name}</span>
            </Link>
            <div className="ft__cols">
              {columns.map((col, i) => (
                <div key={col.n} className={`ft__c${open === i ? " open" : ""}`}>
                  <button type="button" aria-expanded={open === i} onClick={() => setOpen((now) => (now === i ? null : i))}>
                    {col.title}
                    <Icon name="plus" className="pl" />
                    <Icon name="minus" className="m" />
                  </button>
                  <h3 {...editable(isPreview, `col${col.n}Title`)}>{col.title}</h3>
                  <div>
                    {col.links.map((link, j) =>
                      col.isSocial ? (
                        // eslint-disable-next-line react/jsx-key
                        <a key={`${link.label}-${j}`} {...(link.props as object)}>
                          {link.label}
                        </a>
                      ) : link.href.startsWith("/") ? (
                        <Link key={`${link.label}-${j}`} href={link.href}>
                          {link.label}
                        </Link>
                      ) : (
                        <a key={`${link.label}-${j}`} href={link.href}>
                          {link.label}
                        </a>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="ft__rule" />
        </>
      ) : null}
      <div className="ft__b">
        <div>
          {!hidden && copyright ? <span {...editable(isPreview, "copyrightText")}>{copyright}</span> : null}
          {showPlatformBadge !== false ? (
            <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
              Made with PixeoCommerce
            </a>
          ) : null}
        </div>
        {!hidden && region ? <span {...editable(isPreview, "region")}>{region}</span> : null}
      </div>
    </footer>
  );
}
