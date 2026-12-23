"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { SocialLinks } from "@/components/themes/shared/SocialLinks";
import { kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";

export default function Footer() {
  const f = useKitSection("footer");
  const { store, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();

  if (f.enabled === false) return null;

  const year = new Date().getFullYear();
  const copyright = str(f.copyrightText).trim() || `© ${year} ${str(store?.name) || "Lacelle"}.`;

  const columns = [
    { heading: str(f.col1Heading) || "Shop", links: list(f.col1Links) },
    { heading: str(f.col2Heading) || "Help", links: list(f.col2Links) },
    { heading: str(f.col3Heading) || "About", links: list(f.col3Links) },
  ];

  return (
    <EditorSectionMarker sectionId={String(f.id || "footer")} isPreview={Boolean(isPreview)} section={f}>
      <footer className="lc-footer">
        <div className="lc-ft-inner">
          <div className="lc-ft-top">
            {columns.map((col) => (
              <div key={col.heading} className="lc-ft-col">
                <h2 className="lc-ft-h">{col.heading}</h2>
                <ul>
                  {col.links.map((row, idx) => {
                    const label = str(row.label).trim();
                    const href = kitHref(row.link, getStoreLink);
                    if (!label || !href) return null;
                    const external = /^https?:\/\//i.test(href);
                    return (
                      <li key={`${col.heading}-${idx}`}>
                        {external ? (
                          <a href={href} target="_blank" rel="noopener noreferrer">
                            {label}
                          </a>
                        ) : (
                          <Link href={href}>{label}</Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            {f.showSocial !== false ? (
              <div className="lc-ft-social">
                <SocialLinks links={store?.social_links} className="lc-ft-social" />
              </div>
            ) : null}
          </div>

          <div className="lc-ft-bottom">
            <p className="lc-copy">{copyright}</p>
            {f.showPaymentIcons !== false ? (
              <div className="lc-pay" aria-label="Payment methods">
                <img src="/themes/lacelle/img/pay-visa.webp" alt="Visa" width={48} height={30} />
                <img src="/themes/lacelle/img/pay-mastercard.webp" alt="Mastercard" width={48} height={30} />
              </div>
            ) : null}
          </div>
        </div>
      </footer>
    </EditorSectionMarker>
  );
}
