"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice } from "@/lib/commerce/productUtils";
import ProductCard from "./ProductCard";

const PAGE_SIZE = 12;

const categoryOf = (product: any): string =>
  String(product.categories?.id ?? product.category_id ?? product.product_categories?.[0]?.category_id ?? "");

const added = (product: any) => new Date(product.created_at ?? 0).getTime() || 0;

function productSizes(product: any): string[] {
  const groups = Array.isArray(product.product_option_groups) ? product.product_option_groups : [];
  const sizeGroup = groups.find((g: any) => /size/i.test(String(g.name ?? "")));
  return Array.isArray(sizeGroup?.product_option_values)
    ? sizeGroup.product_option_values.map((v: any) => String(v.value))
    : [];
}

export default function CollectionView({ title, products }: PageViewData["collection"]) {
  const { isPreview, categories } = useStorefront();
  const getStoreLink = useStoreLink();
  const searchParams = useSearchParams();
  const s = useKitSection("collection_page");

  const catParam = (searchParams?.get("cat") ?? "").trim().toLowerCase();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [size, setSize] = useState("");
  const [priceBand, setPriceBand] = useState("");
  const [sort, setSort] = useState("featured");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!catParam) return;
    const match = categories.find(
      (c: any) =>
        String(c.name ?? "").trim().toLowerCase() === catParam ||
        String(c.slug ?? "").trim().toLowerCase() === catParam
    );
    if (match) {
      setCategory(String(match.id));
      setPage(1);
    }
  }, [catParam, categories]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const catOptions = useMemo(
    () => categories.filter((c: any) => products.some((p: any) => categoryOf(p) === String(c.id))),
    [categories, products]
  );

  const sizeOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const p of products) {
      for (const sz of productSizes(p)) seen.add(sz);
    }
    return Array.from(seen);
  }, [products]);

  const filtered = useMemo(() => {
    return products.filter((p: any) => {
      if (category && categoryOf(p) !== category) return false;
      if (size && !productSizes(p).includes(size)) return false;
      if (priceBand) {
        const price = getCardPrice(p).price;
        if (priceBand === "under-50" && price >= 50) return false;
        if (priceBand === "50-100" && (price < 50 || price > 100)) return false;
        if (priceBand === "over-100" && price <= 100) return false;
      }
      return true;
    });
  }, [products, category, size, priceBand]);

  const sorted = useMemo(() => {
    if (sort === "featured") return filtered;
    return [...filtered].sort((a: any, b: any) =>
      sort === "newest"
        ? added(b) - added(a)
        : (getCardPrice(a).price - getCardPrice(b).price) * (sort === "low" ? 1 : -1)
    );
  }, [filtered, sort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const shown = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const heading = title || str(s.title, "ALL PIECES");
  const count = str(sorted.length === 1 ? s.countOne : s.countMany, "{count} items").replace("{count}", String(sorted.length));

  const clearAll = () => {
    setCategory("");
    setSize("");
    setPriceBand("");
    setPage(1);
  };

  return (
    <section className="kl-collection kl-wrap">
      <nav className="kl-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>{str(s.homeLabel, "Home")}</Link>
        <span>/</span>
        {title ? (
          <>
            <Link href={getStoreLink("/collections/all")}>{str(s.shopLabel, "Catalog")}</Link>
            <span>/</span>
            <span>{title}</span>
          </>
        ) : (
          <span>{str(s.shopLabel, "Catalog")}</span>
        )}
      </nav>

      <div className="kl-page-head">
        <h1 {...(title ? {} : editable(isPreview, "title"))}>{heading}</h1>
        <span aria-live="polite">{count}</span>
      </div>

      <div className="kl-toolbar">
        {s.showFilters !== false ? (
          <button type="button" className="kl-filter-btn" onClick={() => setDrawerOpen(true)}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>{str(s.filtersLabel, "Filters")}</span>
          </button>
        ) : (
          <span />
        )}

        <label className="kl-sort">
          <span {...editable(isPreview, "sortLabel")}>{str(s.sortLabel, "Sort by")}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="featured">{str(s.sortFeaturedLabel, "Featured")}</option>
            <option value="newest">{str(s.sortNewestLabel, "Newest")}</option>
            <option value="low">{str(s.sortLowLabel, "Price: low to high")}</option>
            <option value="high">{str(s.sortHighLabel, "Price: high to low")}</option>
          </select>
        </label>
      </div>

      {shown.length > 0 ? (
        <div className="kl-col-grid-wrap">
          <div className="kl-grid-4">
            {shown.map((product: any) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      ) : (
        <p {...editable(isPreview, "emptyText")}>{str(s.emptyText, "No pieces match these filters.")}</p>
      )}

      {totalPages > 1 ? (
        <div className="kl-pagination">
          <button type="button" className="kl-chip" disabled={currentPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Previous
          </button>
          <span>
            {currentPage} / {totalPages}
          </span>
          <button type="button" className="kl-chip" disabled={currentPage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
            Next
          </button>
        </div>
      ) : null}

      {drawerOpen ? (
        <div
          className="kl-filter-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={str(s.filtersTitle, "Filters")}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="kl-drawer kl-drawer--left">
            <div className="kl-drawer-head">
              <h2 className="kl-display kl-drawer-title">
                {str(s.filtersTitle, "Filters")}
              </h2>
              <button type="button" className="kl-close-btn" onClick={() => setDrawerOpen(false)} aria-label="Close filters">
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            {catOptions.length > 0 ? (
              <div className="kl-filter-group">
                <h3 className="kl-filter-heading">Category</h3>
                <label className="kl-check-row">
                  <input
                    type="checkbox"
                    checked={category === ""}
                    onChange={() => {
                      setCategory("");
                      setPage(1);
                    }}
                  />
                  <span>{str(s.allLabel, "All")}</span>
                </label>
                {catOptions.map((c: any) => (
                  <label key={c.id} className="kl-check-row">
                    <input
                      type="checkbox"
                      checked={category === String(c.id)}
                      onChange={() => {
                        setCategory((cur) => (cur === String(c.id) ? "" : String(c.id)));
                        setPage(1);
                      }}
                    />
                    <span>{c.name}</span>
                  </label>
                ))}
              </div>
            ) : null}

            {sizeOptions.length > 0 ? (
              <div className="kl-filter-group">
                <h3 className="kl-filter-heading">Size</h3>
                <div className="kl-sizes" style={{ marginBottom: 0 }}>
                  {sizeOptions.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className={`kl-size-btn${size === sz ? " is-active" : ""}`}
                      aria-pressed={size === sz}
                      onClick={() => {
                        setSize((cur) => (cur === sz ? "" : sz));
                        setPage(1);
                      }}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="kl-filter-group">
              <h3>Price</h3>
              <div className="kl-filter-options">
                {[
                  { id: "under-50", label: "Under 50" },
                  { id: "50-100", label: "50 – 100" },
                  { id: "over-100", label: "Over 100" },
                ].map((band) => (
                  <button
                    key={band.id}
                    type="button"
                    className="kl-chip"
                    aria-pressed={priceBand === band.id}
                    onClick={() => {
                      setPriceBand((cur) => (cur === band.id ? "" : band.id));
                      setPage(1);
                    }}
                  >
                    {band.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginTop: "auto", display: "flex", gap: 10 }}>
              <button type="button" className="kl-btn kl-btn--outline" style={{ flex: 1 }} onClick={clearAll}>
                {str(s.clearFiltersLabel, "Clear all")}
              </button>
              <button type="button" className="kl-btn kl-btn--lime" style={{ flex: 1 }} onClick={() => setDrawerOpen(false)}>
                {str(s.applyFiltersLabel, "Apply filters")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
