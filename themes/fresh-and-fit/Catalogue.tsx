"use client";

/** The product grid: home page and category pages. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { SectionColourScope } from "@/components/themes/shared/SectionColourScope";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { BUTTON_COLOUR_CLASS, MAIN_LOOK, buttonColourStyle } from "@/lib/themes/buttonColours";
import { getCardPrice, valuesInOrder } from "@/lib/commerce/productUtils";
import { ProductCard } from "./shared";
import { useMoreProducts } from "./more";

const sizesOf = (product: any): string[] =>
  (product.product_option_groups ?? [])
    .filter((g: any) => /size/i.test(String(g.name ?? "")))
    .flatMap((g: any) => valuesInOrder<any>(g.product_option_values).map((v) => String(v.value)));

function sorted(list: any[], sort: string): any[] {
  const price = (p: any) => getCardPrice(p).price;
  const by: Record<string, (a: any, b: any) => number> = {
    "price-asc": (a, b) => price(a) - price(b),
    "price-desc": (a, b) => price(b) - price(a),
    name: (a, b) => String(a.name).localeCompare(String(b.name)),
  };
  return by[sort] ? [...list].sort(by[sort]) : list;
}

export function Catalogue({ products, title, categoryId }: { products: any[]; title?: string; categoryId?: string | null }) {
  const s = useKitSection("catalog_grid");
  const header = useKitSection("header");
  const { store, products: all = [], isPreview } = useStorefront();
  const perPage = Math.max(1, Math.floor(Number(s.perPage)) || 25);
  const [shown, setShown] = useState(perPage);
  const [sizes, setSizes] = useState<string[]>([]);
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [focusAt, setFocusAt] = useState<number | null>(null);
  const grid = useRef<HTMLUListElement>(null);
  const more = useMoreProducts({ storeId: isPreview ? undefined : store?.id, loaded: all.length, categoryId });

  useEffect(() => setShown(perPage), [perPage]);

  const listed = useMemo(() => {
    const sort = str(s.sort, "newest");
    const own = products.filter((p: any) => p && p.active !== false);
    // Later products are added after the ones already on screen, so nothing jumps.
    return [...sorted(own, sort), ...sorted(more.extra, sort)];
  }, [products, more.extra, s.sort]);
  const sizeOptions = useMemo(() => [...new Set(listed.flatMap(sizesOf))], [listed]);
  const filtered = listed.filter((p) => {
    const price = getCardPrice(p).price;
    return (
      (sizes.length === 0 || sizesOf(p).some((v) => sizes.includes(v))) &&
      (min === "" || !Number.isFinite(Number(min)) || price >= Number(min)) &&
      (max === "" || !Number.isFinite(Number(max)) || price <= Number(max))
    );
  });

  useEffect(() => {
    if (focusAt === null || filtered.length <= focusAt) return;
    const card = grid.current?.children[focusAt] as HTMLElement | undefined;
    if (card) {
      card.tabIndex = -1;
      card.focus({ preventScroll: true });
    }
    setFocusAt(null);
  }, [focusAt, filtered.length]);

  async function showMore() {
    const before = Math.min(shown, filtered.length);
    if (shown + perPage > filtered.length && more.possible) {
      await more.load(new Set(listed.map((p) => p.id)));
    }
    setShown(before + perPage);
    setFocusAt(before);
  }

  const reset = () => setShown(perPage);
  const clear = () => {
    setSizes([]);
    setMin("");
    setMax("");
    reset();
  };
  const hasMore = shown < filtered.length || more.possible;

  return (
    <section className="frame">
      <h1 className="sr">{title || str(s.heading)}</h1>
      {s.showFilters === true ? (
        <div className="filters">
          <button type="button" className="filters-button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
            <span {...editable(isPreview, "filtersLabel")}>{str(s.filtersLabel)}</span>
          </button>
          {filtersOpen ? (
            <div className="filters-panel">
              {sizeOptions.length > 0 ? (
                <fieldset>
                  <legend>{str(s.sizeLabel)}</legend>
                  <div className="sizes">
                    {sizeOptions.map((size) => (
                      <label key={size}>
                        <input
                          type="checkbox"
                          checked={sizes.includes(size)}
                          onChange={() => {
                            setSizes(sizes.includes(size) ? sizes.filter((v) => v !== size) : [...sizes, size]);
                            reset();
                          }}
                        />
                        <span>{size}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <fieldset>
                <legend>{str(s.priceLabel)}</legend>
                <div className="price-range">
                  <label>
                    <span>{str(s.minLabel)}</span>
                    <input type="text" inputMode="numeric" value={min} onChange={(e) => (setMin(e.target.value), reset())} />
                  </label>
                  <label>
                    <span>{str(s.maxLabel)}</span>
                    <input type="text" inputMode="numeric" value={max} onChange={(e) => (setMax(e.target.value), reset())} />
                  </label>
                </div>
              </fieldset>
              <button type="button" className="text-button" onClick={clear}>
                {str(s.clearLabel)}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {filtered.length > 0 ? (
        <ul ref={grid} className="catalog" style={{ "--cols": Number(s.columns) || 5 } as React.CSSProperties}>
          {filtered.slice(0, shown).map((product: any, i: number) => (
            <ProductCard key={product.id} product={product} words={s} eager={i < 5} hearts={header.showHearts === true} />
          ))}
        </ul>
      ) : (
        <div className="empty">
          <p {...editable(isPreview, listed.length ? "noMatchText" : "emptyText")}>{str(listed.length ? s.noMatchText : s.emptyText)}</p>
          {listed.length ? (
            <button type="button" className="text-button" onClick={clear}>
              {str(s.clearLabel)}
            </button>
          ) : null}
        </div>
      )}

      {hasMore ? (
        <div className="more">
          {more.failed ? <p role="status">{str(s.loadFailedText)}</p> : null}
          <button
            type="button"
            className={`button ${BUTTON_COLOUR_CLASS}`}
            style={buttonColourStyle(s, "showMoreLabel", "main", MAIN_LOOK)}
            disabled={more.loading}
            onClick={showMore}
          >
            {str(more.loading ? s.loadingLabel : s.showMoreLabel)}
          </button>
        </div>
      ) : null}
    </section>
  );
}

export function HomeCatalogue() {
  const { products = [] } = useStorefront();
  return <Catalogue products={products} />;
}

export default function CollectionView({ slug, title, products }: PageViewData["collection"]) {
  const s = useKitSection("catalog_grid");
  const { categories = [], isPreview } = useStorefront();
  const category = categories.find((c: any) => c.slug === slug);
  return (
    <SectionColourScope section={s}>
      <div data-editor-section={isPreview ? "catalog_grid" : undefined}>
        <Catalogue key={slug} products={products} title={title} categoryId={!slug || slug === "all" ? undefined : category?.id ?? null} />
      </div>
    </SectionColourScope>
  );
}
