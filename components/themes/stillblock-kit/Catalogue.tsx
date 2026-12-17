"use client";

/** The catalogue: path line, filters drawer, product grid and page numbers. Home and collection pages. */
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, SlidersHorizontal, X } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection, type KitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice } from "@/lib/commerce/productUtils";
import ProductCard from "./ProductCard";

const isSize = (name: string) => /size/i.test(name);

const sizesOf = (product: any): string[] =>
  (product.product_option_groups ?? [])
    .filter((g: any) => isSize(String(g.name ?? "")))
    .flatMap((g: any) => (g.product_option_values ?? []).map((v: any) => String(v.value)));

function categoriesOf(product: any, categories: any[]): string[] {
  const linked = (product.product_categories ?? []).map(
    (row: any) => row.categories?.name ?? categories.find((c: any) => c.id === row.category_id)?.name
  );
  const own = product.categories?.name ?? categories.find((c: any) => c.id === product.category_id)?.name;
  return [...new Set<string>([own, ...linked].filter(Boolean))];
}

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

interface Filters {
  categories: string[];
  sizes: string[];
  min: string;
  max: string;
}

const NONE: Filters = { categories: [], sizes: [], min: "", max: "" };

function Drawer({
  s,
  filters,
  options,
  count,
  set,
  onClose,
}: {
  s: KitSection;
  filters: Filters;
  options: { categories: string[]; sizes: string[] };
  count: number;
  set: (next: Filters) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  const close = () => ref.current?.close();
  const show = str(count === 1 ? s.showOneLabel : s.showManyLabel).replace("{count}", String(count));

  return (
    <dialog ref={ref} className="sb-filters" aria-labelledby={titleId} onClose={onClose} onClick={(e) => e.target === ref.current && close()}>
      <div className="sb-filters-body">
        <div className="sb-filters-head">
          <h2 id={titleId} className="pc-heading">
            {str(s.filtersLabel)}
          </h2>
          <button type="button" className="sb-icon" aria-label={str(s.closeLabel)} onClick={close}>
            <X aria-hidden="true" />
          </button>
        </div>
        {options.categories.length > 0 ? (
          <fieldset>
            <legend>{str(s.categoryLabel)}</legend>
            {options.categories.map((name) => (
              <label key={name} className="sb-check">
                <input
                  type="checkbox"
                  checked={filters.categories.includes(name)}
                  onChange={() => set({ ...filters, categories: toggle(filters.categories, name) })}
                />
                {name}
              </label>
            ))}
          </fieldset>
        ) : null}
        {options.sizes.length > 0 ? (
          <fieldset>
            <legend>{str(s.sizeLabel)}</legend>
            <div className="sb-chips">
              {options.sizes.map((size) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={filters.sizes.includes(size)}
                  onClick={() => set({ ...filters, sizes: toggle(filters.sizes, size) })}
                >
                  {size}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        <fieldset>
          <legend>{str(s.priceLabel)}</legend>
          <div className="sb-price-range">
            {(["min", "max"] as const).map((key) => (
              <label key={key}>
                <span>{str(key === "min" ? s.minLabel : s.maxLabel)}</span>
                <input type="number" inputMode="numeric" min={0} value={filters[key]} onChange={(e) => set({ ...filters, [key]: e.target.value })} />
              </label>
            ))}
          </div>
        </fieldset>
        <button type="button" className="sb-link" onClick={() => set(NONE)}>
          {str(s.clearLabel)}
        </button>
        <button type="button" className="sb-button sb-filters-show" onClick={close}>
          {show}
        </button>
      </div>
    </dialog>
  );
}

export function Catalogue({ products, title }: { products: any[]; title?: string }) {
  const s = useKitSection("catalog_grid");
  const { categories, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const [filters, setFilters] = useState<Filters>(NONE);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const top = useRef<HTMLDivElement>(null);

  const listed = useMemo(() => products.filter((p: any) => p && p.active !== false), [products]);
  const options = useMemo(
    () => ({
      categories: [...new Set(listed.flatMap((p) => categoriesOf(p, categories)))],
      sizes: [...new Set(listed.flatMap(sizesOf))],
    }),
    [listed, categories]
  );
  const shown = useMemo(
    () =>
      listed.filter((p) => {
        const price = getCardPrice(p).price;
        return (
          (filters.categories.length === 0 || categoriesOf(p, categories).some((c) => filters.categories.includes(c))) &&
          (filters.sizes.length === 0 || sizesOf(p).some((v) => filters.sizes.includes(v))) &&
          (filters.min === "" || price >= Number(filters.min)) &&
          (filters.max === "" || price <= Number(filters.max))
        );
      }),
    [listed, filters, categories]
  );

  const perPage = Math.max(1, Math.floor(Number(s.perPage)) || 16);
  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  const current = Math.min(page, pages);
  const set = (next: Filters) => {
    setFilters(next);
    setPage(1);
  };
  const go = (next: number) => {
    setPage(next);
    top.current?.scrollIntoView({ block: "start" });
  };
  const home = str(s.homeLabel);
  const catalog = str(s.catalogLabel);

  return (
    <div className="sb-catalogue" ref={top}>
      <nav className="sb-crumbs" aria-label={catalog}>
        <Link href={getStoreLink("/")}>{home}</Link>
        <span aria-hidden="true">/</span>
        {title ? <Link href={getStoreLink("/collections/all")}>{catalog}</Link> : <span {...editable(isPreview, "catalogLabel")}>{catalog}</span>}
        {title ? (
          <>
            <span aria-hidden="true">/</span>
            <span>{title}</span>
          </>
        ) : null}
      </nav>
      <h1 className="sr-only">{title || catalog}</h1>
      {s.showFilters !== false ? (
        <button type="button" className="sb-filters-button pc-heading" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <SlidersHorizontal aria-hidden="true" />
          <span {...editable(isPreview, "filtersLabel")}>{str(s.filtersLabel)}</span>
        </button>
      ) : null}

      {shown.length > 0 ? (
        <ul className="sb-grid" data-columns={str(s.columns, "4")}>
          {shown.slice((current - 1) * perPage, current * perPage).map((product: any) => (
            <li key={product.id}>
              <ProductCard product={product} soldOutLabel={str(s.soldOutLabel)} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="sb-empty">
          <h2 className="pc-heading">{str(s.emptyHeading)}</h2>
          <p>{str(s.emptyText)}</p>
          <button type="button" className="sb-link" onClick={() => set(NONE)}>
            {str(s.clearLabel)}
          </button>
        </div>
      )}

      {pages > 1 ? (
        <nav className="sb-pager" aria-label={str(s.pagerLabel)}>
          <button type="button" aria-label={str(s.previousLabel)} disabled={current === 1} onClick={() => go(current - 1)}>
            <ChevronLeft aria-hidden="true" />
          </button>
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" aria-current={n === current ? "page" : undefined} onClick={() => go(n)}>
              <span>{n}</span>
            </button>
          ))}
          <button type="button" aria-label={str(s.nextLabel)} disabled={current === pages} onClick={() => go(current + 1)}>
            <ChevronRight aria-hidden="true" />
          </button>
        </nav>
      ) : (
        <div className="sb-catalogue-end" />
      )}

      {open ? <Drawer s={s} filters={filters} options={options} count={shown.length} set={set} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

export function HomeCatalogue() {
  const { products = [] } = useStorefront();
  return <Catalogue products={products} />;
}

export default function CollectionView({ title, products }: PageViewData["collection"]) {
  return <Catalogue products={products} title={title} />;
}
