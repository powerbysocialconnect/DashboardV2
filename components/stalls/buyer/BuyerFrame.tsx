"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { resolveBuyerPagesLink } from "@/lib/stores/routing";
import { buyFonts } from "./fonts";
import "./buyer.css";

const PAGES = [
  { href: "/buying", label: "Orders" },
  { href: "/buying/messages", label: "Messages" },
  { href: "/buying/details", label: "Details" },
] as const;

export function BuyerTop({ children }: { children?: ReactNode }) {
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
        {children}
      </div>
    </header>
  );
}

/** Sign-in and the private order link: the same look without the account menu. */
export function BuyerPlainFrame({ children }: { children: ReactNode }) {
  return (
    <div className={`pc-buy ${buyFonts}`}>
      <BuyerTop />
      <main className="pc-buy-plain">{children}</main>
    </div>
  );
}

export function BuyerFrame({ seller, children }: { seller: boolean; children: ReactNode }) {
  const path = usePathname();
  const current = path.startsWith("/buying/messages") ? 1 : path.startsWith("/buying/details") ? 2 : 0;

  return (
    <div className={`pc-buy ${buyFonts}`}>
      <BuyerTop>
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
