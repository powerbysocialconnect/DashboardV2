"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { resolveBuyerPagesLink } from "@/lib/stores/routing";
import { BUYER_THEME_INIT_SCRIPT, type BuyerTheme } from "./buyerTheme";
import { BuyerThemeToggle } from "./BuyerThemeToggle";
import { buyFonts } from "./fonts";
import "./buyer.css";

const PAGES = [
  { href: "/buying/account", label: "Account" },
  { href: "/buying", label: "Orders" },
  { href: "/buying/messages", label: "Messages" },
  { href: "/buying/details", label: "Details" },
] as const;

export function BuyerTop({
  initialTheme = "light",
  children,
}: {
  initialTheme?: BuyerTheme;
  children?: ReactNode;
}) {
  const [currentHost, setCurrentHost] = useState<string | null>(null);
  const [currentProtocol, setCurrentProtocol] = useState<string | undefined>(undefined);
  useEffect(() => {
    setCurrentHost(window.location.host);
    setCurrentProtocol(window.location.protocol);
  }, []);

  const logoLink = resolveBuyerPagesLink("/buying", currentHost, {
    protocol: currentProtocol,
  });
  const logoContent = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/buying/pixeo-mark.png" alt="" width={32} height={32} />
      <span>PixeoCommerce.</span>
    </>
  );

  return (
    <header className="pc-buy-top">
      <div className="pc-buy-wide">
        {logoLink.external ? (
          <a href={logoLink.href} className="pc-buy-brand">
            {logoContent}
          </a>
        ) : (
          <Link href={logoLink.href} className="pc-buy-brand">
            {logoContent}
          </Link>
        )}
        <div className="pc-buy-top-right">
          {children}
          <BuyerThemeToggle initialTheme={initialTheme} />
        </div>
      </div>
    </header>
  );
}

/** Sign-in and the private order link: the same look without the account menu. */
export function BuyerPlainFrame({
  initialTheme = "light",
  children,
}: {
  initialTheme?: BuyerTheme;
  children: ReactNode;
}) {
  return (
    <div className={`pc-buy ${buyFonts}`} data-theme={initialTheme}>
      <script dangerouslySetInnerHTML={{ __html: BUYER_THEME_INIT_SCRIPT }} />
      <BuyerTop initialTheme={initialTheme} />
      <main className="pc-buy-plain">{children}</main>
    </div>
  );
}

export function BuyerFrame({
  seller,
  initialTheme = "light",
  children,
}: {
  seller: boolean;
  initialTheme?: BuyerTheme;
  children: ReactNode;
}) {
  const path = usePathname();
  const current = path.startsWith("/buying/account")
    ? 0
    : path.startsWith("/buying/messages")
      ? 2
      : path.startsWith("/buying/details")
        ? 3
        : 1;

  return (
    <div className={`pc-buy ${buyFonts}`} data-theme={initialTheme}>
      <script dangerouslySetInnerHTML={{ __html: BUYER_THEME_INIT_SCRIPT }} />
      <BuyerTop initialTheme={initialTheme}>
        {seller ? (
          <nav className="pc-buy-switch" aria-label="Buying or selling">
            <Link href="/buying" aria-current="true">Buying</Link>
            <Link href="/dashboard/stall">Selling</Link>
          </nav>
        ) : null}
      </BuyerTop>
      <nav className="pc-buy-nav" aria-label="Your buying">
        <div className="pc-buy-wide">
          {PAGES.map((page, i) => (
            <Link key={page.href} href={page.href} aria-current={i === current ? "page" : undefined}>
              {page.label}
            </Link>
          ))}
        </div>
      </nav>
      <main className="pc-buy-main">{children}</main>
    </div>
  );
}
