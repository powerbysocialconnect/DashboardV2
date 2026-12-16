"use client";

/** Count and cards under the filter bar. */
import React from "react";
import ProductCard from "./ProductCard";
import { useFilterWords, type useProductFilters } from "./filters";

export default function ProductGrid({ filters }: { filters: ReturnType<typeof useProductFilters> }) {
  const words = useFilterWords();
  const { shown } = filters;
  return (
    <>
      <p className="rv-count" role="status">
        {(shown.length === 1 ? words.countOne : words.countMany).replace("{count}", String(shown.length))}
      </p>
      {shown.length > 0 ? (
        <ul className="rv-grid">
          {shown.map((product) => (
            <li key={product.id}>
              <ProductCard product={product} fit />
            </li>
          ))}
        </ul>
      ) : (
        <div className="rv-none">
          <p>{words.empty}</p>
          {filters.filtered ? (
            <button type="button" className="rv-underline-link" onClick={filters.clear}>
              <span>{words.clear}</span>
            </button>
          ) : null}
        </div>
      )}
    </>
  );
}
