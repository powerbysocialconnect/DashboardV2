"use client";

import React from "react";
import Link from "next/link";
import { useMenu } from "./Header";
import { useSocials } from "./parts";
import { usePortfolio } from "./usePortfolio";

export default function PortfolioFooter() {
  const { content } = usePortfolio();
  const menu = useMenu();
  const socials = useSocials({ instagram: content.footer.instagramUrl, linkedin: content.footer.linkedinUrl });
  return (
    <footer className="site-footer">
      <div>
        <p className="foot-name">{content.header.brandName}</p>
        {content.footer.line ? <p className="foot-sub">{content.footer.line}</p> : null}
      </div>
      <div className="foot-links">
        <p className="foot-nav">
          {menu.map((item, i) => (
            <React.Fragment key={item.key}>
              {i > 0 ? <span className="sl">/</span> : null}
              <Link href={item.href}>{item.label}</Link>
            </React.Fragment>
          ))}
        </p>
        {socials.length > 0 ? (
          <p className="foot-social">
            {socials.map((social, i) => (
              <React.Fragment key={social.key}>
                {i > 0 ? <span className="sl">/</span> : null}
                <a href={social.url || undefined} target="_blank" rel="noopener noreferrer">
                  {social.label}
                </a>
              </React.Fragment>
            ))}
          </p>
        ) : null}
      </div>
    </footer>
  );
}
