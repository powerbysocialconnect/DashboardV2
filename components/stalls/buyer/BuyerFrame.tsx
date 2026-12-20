"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BuyIcon } from "./BuyIcon";
import { buyFonts } from "./fonts";
import "./buyer.css";

const PAGES = [
  { href: "/buying", label: "Orders", icon: "box" },
  { href: "/buying/messages", label: "Messages", icon: "chat" },
  { href: "/buying/details", label: "Details", icon: "user" },
] as const;

export function BuyerTop({ children }: { children?: ReactNode }) {
  return (
    <header className="pc-buy-top">
      <Link href="/buying" className="pc-buy-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pixeo-mark.png" alt="" width={28} height={30} />
        <span>PixeoCommerce.</span>
      </Link>
      {children}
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

export function BuyerFrame({ name, seller, children }: { name: string; seller: boolean; children: ReactNode }) {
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
        ) : (
          <span className="pc-buy-who">
            <span className="pc-buy-who-name">{name || "Your buying"}</span>
            <span className="pc-buy-who-area">Your buying</span>
          </span>
        )}
      </BuyerTop>
      <div className="pc-buy-body">
        <nav className="pc-buy-nav" aria-label="Your buying">
          <p>Your buying</p>
          {PAGES.map((page, i) => (
            <Link key={page.href} href={page.href} aria-current={i === current ? "page" : undefined}>
              <BuyIcon name={page.icon} />
              {page.label}
            </Link>
          ))}
        </nav>
        <main className="pc-buy-main">{children}</main>
      </div>
    </div>
  );
}
