"use client";

/** The shop and category pages: a title, category tabs, count, sorting and the product grid. */
import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice } from "@/lib/commerce/productUtils";
import { Chevron } from "./icons";
import ProductCard from "./ProductCard";
import { useBrandText } from "./shared";

const added = (product: any) => new Date(product.created_at ?? 0).getTime() || 0;

export default function CollectionView({ title, products }: PageViewData["collection"]) {
  const { categories, isPreview } = useStorefront();
  const pathname = usePathname();
  const brand = useBrandText();
  const getStoreLink = useStoreLink();
  const s = useKitSection("collection_page");
  const [sort, setSort] = useState("featured");
  const [open, setOpen] = useState(false);

  const shown =
    sort === "featured"
      ? products
      : [...products].sort((a: any, b: any) =>
          sort === "newest" ? added(b) - added(a) : (getCardPrice(a).price - getCardPrice(b).price) * (sort === "low" ? 1 : -1)
        );
  const count = str(shown.length === 1 ? s.countOne : s.countMany).replace("{count}", String(shown.length));
  const sorts: Array<[string, string]> = [
    ["featured", str(s.sortFeaturedLabel)],
    ["newest", str(s.sortNewestLabel)],
    ["low", str(s.sortLowLabel)],
    ["high", str(s.sortHighLabel)],
  ];

  const allHref = getStoreLink("/collections/all");
  const tabs = (categories ?? []).map((c: any) => ({ id: c.id, label: str(c.name), href: getStoreLink(`/collections/${c.slug || c.id}`) })).filter((t) => t.label);
  const sortLabel = sorts.find(([value]) => value === sort)?.[1];

  return (
    <div className="cs-wrap cs-listing" data-editor-section={isPreview ? "collection_page" : undefined}>
      <nav className="cs-crumbs" aria-label={str(s.breadcrumbLabel)}>
        <Link href={getStoreLink("/")}>{str(s.homeLabel)}</Link> / <span>{title || str(s.crumbLabel)}</span>
      </nav>
      <header className="cs-listing-head">
        <h1 {...(title ? {} : editable(isPreview, "title"))}>{title || str(s.title)}</h1>
        {!title && str(s.lead) ? <p {...editable(isPreview, "lead")}>{brand(s.lead)}</p> : null}
      </header>
      <div className="cs-listing-bar">
        {s.showTabs !== false && tabs.length ? (
          <nav className="cs-tabs" aria-label={str(s.tabsLabel)}>
            {str(s.allLabel) ? <Link href={allHref} aria-current={title ? undefined : "page"}>{str(s.allLabel)}</Link> : null}
            {tabs.map((tab) => (
              <Link key={tab.id} href={tab.href} aria-current={tab.href === pathname || tab.label === title ? "page" : undefined}>{tab.label}</Link>
            ))}
          </nav>
        ) : null}
        <div className="cs-listing-meta">
          <span aria-live="polite">{count}</span>
          <div
            className="cs-sort"
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}
            onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          >
            <button type="button" aria-expanded={open} aria-label={`${str(s.sortLabel)}: ${sortLabel}`} onClick={() => setOpen(!open)}>
              {sortLabel}
              <Chevron />
            </button>
            <div hidden={!open}>
              {sorts.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={sort === value} onClick={() => { setSort(value); setOpen(false); }}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      {shown.length ? (
        <div className="cs-grid4">
          {shown.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="cs-none">
          <p {...editable(isPreview, "emptyText")}>{str(s.emptyText)}</p>
          <Link className="cs-btn" href={allHref}>
            <span {...editable(isPreview, "emptyButton")}>{str(s.emptyButton)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
