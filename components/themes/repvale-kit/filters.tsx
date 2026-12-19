"use client";

/** Category, size, colour and sort controls shared by the collection and search pages. */
import React, { useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import { getCardPrice } from "@/lib/commerce/productUtils";
import { optionGroups, isColourGroup } from "./options";
import { lineName } from "./ProductCard";

type Sort = "featured" | "newest" | "low" | "high";
type Choice = { category: string; size: string; colour: string; sort: Sort };

const NONE: Choice = { category: "", size: "", colour: "", sort: "featured" };
const isSizeGroup = (name: string) => /^size$/i.test(name.trim());

const valuesOf = (product: any, match: (name: string) => boolean): string[] =>
  optionGroups(product)
    .filter((g) => match(g.name))
    .flatMap((g) => g.values.map((v) => v.value));

export function useFilterWords() {
  const s = useKitSection("collection_page");
  return {
    filters: str(s.filtersLabel, "Filters"),
    category: str(s.categoryLabel, "Category"),
    size: str(s.sizeLabel, "Size"),
    colour: str(s.colourLabel, "Colour"),
    sort: str(s.sortLabel, "Sort"),
    featured: str(s.sortFeaturedLabel, "Featured"),
    newest: str(s.sortNewestLabel, "Newest"),
    low: str(s.sortLowLabel, "Price: low to high"),
    high: str(s.sortHighLabel, "Price: high to low"),
    countOne: str(s.countOne, "{count} product"),
    countMany: str(s.countMany, "{count} products"),
    empty: str(s.emptyText, "No products match these filters."),
    clear: str(s.clearLabel, "Clear filters"),
  };
}

export function useProductFilters(products: any[]) {
  const { categories } = useStorefront();
  const [choice, setChoice] = useState<Choice>(NONE);

  const options = useMemo(() => {
    const unique = (values: string[]) => [...new Set(values.filter(Boolean))];
    return {
      category: unique(products.map((p) => lineName(p, categories))),
      size: unique(products.flatMap((p) => valuesOf(p, isSizeGroup))),
      colour: unique(products.flatMap((p) => valuesOf(p, isColourGroup))),
    };
  }, [products, categories]);

  const shown = useMemo(() => {
    const kept = products.filter(
      (p) =>
        (!choice.category || lineName(p, categories) === choice.category) &&
        (!choice.size || valuesOf(p, isSizeGroup).includes(choice.size)) &&
        (!choice.colour || valuesOf(p, isColourGroup).includes(choice.colour))
    );
    if (choice.sort === "featured") return kept;
    const time = (p: any) => Date.parse(p.created_at ?? "") || 0;
    return [...kept].sort((a, b) =>
      choice.sort === "newest"
        ? time(b) - time(a)
        : (getCardPrice(a).price - getCardPrice(b).price) * (choice.sort === "low" ? 1 : -1)
    );
  }, [products, categories, choice]);

  return {
    shown,
    options,
    choice,
    set: (patch: Partial<Choice>) => setChoice((current) => ({ ...current, ...patch })),
    clear: () => setChoice(NONE),
    filtered: Boolean(choice.category || choice.size || choice.colour),
  };
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: React.ReactNode }) {
  return (
    <label className="rv-select">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
      <ChevronDown aria-hidden="true" />
    </label>
  );
}

/** Phones hide the three filters behind one button; computers show them in a row. */
export function FilterBar({ filters }: { filters: ReturnType<typeof useProductFilters> }) {
  const words = useFilterWords();
  const [open, setOpen] = useState(false);
  const panel = useId();
  const { options, choice, set } = filters;
  const groups = (["category", "size", "colour"] as const).filter((key) => options[key].length > 0);
  const active = groups.filter((key) => choice[key]).length;

  return (
    <div className="rv-filters">
      {groups.length > 0 ? (
        <>
          <button type="button" className="rv-filters-toggle" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
            <span>
              {words.filters}
              {active ? ` (${active})` : ""}
            </span>
            <ChevronDown aria-hidden="true" />
          </button>
          <div id={panel} className="rv-filters-panel" data-open={open || undefined}>
            {groups.map((key) => (
              <Select key={key} label={words[key]} value={choice[key]} onChange={(value) => set({ [key]: value })}>
                <option value="">{words[key]}</option>
                {options[key].map((value) => (
                  <option key={value} value={value}>
                    {`${words[key]}: ${value}`}
                  </option>
                ))}
              </Select>
            ))}
          </div>
        </>
      ) : null}
      <div className="rv-sort">
        <Select label={words.sort} value={choice.sort} onChange={(value) => set({ sort: value as Sort })}>
          {(["featured", "newest", "low", "high"] as const).map((key) => (
            <option key={key} value={key}>
              {`${words.sort}: ${words[key]}`}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
