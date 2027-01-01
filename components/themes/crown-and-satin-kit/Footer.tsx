"use client";

import React from "react";
import Link from "next/link";
import { useHere } from "./useHere";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { listSocialLinks } from "@/lib/social/links";
import { editable, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { usePageHref, useStoreName, wordmarkFor } from "./shared";

export default function CrownFooter() {
  const f = useKitSection("footer");
  const h = useKitSection("header");
  const { store, isPreview } = useStorefront();
  const pageHref = usePageHref();
  const pathname = useHere();
  const name = useStoreName();
  const logo = str(h.logoImage).trim() || str(store?.logo_url) || wordmarkFor(name);
  const social = f.showSocial === false ? [] : listSocialLinks(store?.social_links);
  const privacy = pageHref(f.privacyLink);
  if (f.enabled === false) return null;

  const column = (titleKey: string, title: unknown, links: unknown) => {
    const rows = list(links)
      .map((row) => ({ label: str(row.label), href: pageHref(row.link) }))
      .filter((row) => row.label && row.href);
    return rows.length ? (
      <div>
        <h2 {...editable(isPreview, titleKey)}>{str(title)}</h2>
        <ul>
          {rows.map((row, i) => (
            <li key={`${row.label}-${i}`}>
              <Link href={row.href} className={row.href === pathname ? "is-active" : undefined}>{row.label}</Link>
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  };

  return (
    <footer className="cs-footer">
      <div className="cs-wrap cs-footer-main">
        {column("col1Title", f.col1Title, f.col1Links)}
        {column("col2Title", f.col2Title, f.col2Links)}
        <div>
          <p className="cs-footer-logo">{logo ? <img src={logo} alt={name} /> : name}</p>
          <p className="cs-footer-about" {...editable(isPreview, "about")}>{str(f.about)}</p>
          {social.length ? (
            <div className="cs-social">
              {social.map(({ platform, label, href }) => (
                <a key={platform} {...socialLinkProps(platform, label, href)}>
                  <SocialIcon platform={platform} />
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <div className="cs-wrap cs-footer-small">
        <span suppressHydrationWarning>{str(f.smallPrint).trim() || `\u00a9 ${new Date().getFullYear()} ${name}`}</span>
        {privacy ? <Link href={privacy}>{str(f.privacyLabel)}</Link> : null}
      </div>
    </footer>
  );
}
