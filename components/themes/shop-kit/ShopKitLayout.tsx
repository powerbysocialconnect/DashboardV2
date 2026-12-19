"use client";

/**
 * Shared layout of the shop kit themes. A theme's Layout.tsx only passes its own
 * definition; colours and fonts come from that theme's tokens.
 */
import React, { useMemo } from "react";
import "./shop-kit.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { ProductPageExtrasProvider, type ProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { applyLiveHonestWords } from "@/lib/themes/liveHonestWords";
import type { ThemeDefinition } from "@/lib/themes/types";
import type { UIStrings } from "@/lib/themes/uiStrings";
import ShopKitHeader from "./Header";
import ShopKitFooter from "./Footer";
import { ProductNotes, renderKitSection } from "./sections";
import { csv, list, str, type KitSection } from "./shared";

/** Sections that are drawn by the header, footer, drawer or product page, not in the page body. */
const NOT_IN_BODY = new Set(["announcement_bar", "header", "footer", "product_page", "size_guide", "product_specs", "cart_words", "search_overlay"]);

function defaultSections(theme: ThemeDefinition): KitSection[] {
  return theme.editableSections.map((section) => ({
    id: section.id,
    type: section.type,
    enabled: section.defaultEnabled !== false,
    ...Object.fromEntries(section.fields.filter((f) => f.defaultValue !== undefined).map((f) => [f.key, f.defaultValue])),
  }));
}

/** The drawer words the website owner can change, mapped to the shared drawer's names. */
function cartDrawerWords(words: KitSection): Array<[unknown, keyof UIStrings]> {
  return [
    [words.title, "shoppingCart"],
    [words.emptyTitle, "cartEmptyTitle"],
    [words.emptyText, "cartEmptyDescription"],
    [words.continueLabel, "continueShopping"],
    [words.subtotalLabel, "subtotal"],
    [words.totalLabel, "total"],
    [words.totalBeforeDeliveryLabel, "totalBeforeDelivery"],
    [words.checkoutLabel, "goToCheckout"],
    [words.payingLabel, "goingToPayment"],
    [words.removeLabel, "remove"],
    [words.discountLabel, "discountCode"],
    [words.discountPlaceholder, "discountCodePlaceholder"],
    [words.applyLabel, "apply"],
  ];
}

/** What a theme built on the kit may draw its own way. */
export interface ShopKitOverrides {
  header?: React.ComponentType;
  footer?: React.ComponentType;
  /** A theme's own block; null leaves it to the kit. */
  renderSection?: (section: KitSection) => React.ReactNode;
  /** Section types that hold words only, with no block in the page body. */
  wordSections?: string[];
  /** Store pages this theme draws itself. */
  views?: ThemePageViews;
  cartDrawer?: React.ComponentType;
  searchPanel?: React.ComponentType;
}

export default function ShopKitLayout({
  theme,
  header = ShopKitHeader,
  footer = ShopKitFooter,
  renderSection,
  wordSections = [],
  views,
  cartDrawer,
  searchPanel,
  ...props
}: ThemeLayoutProps & ShopKitOverrides & { theme: ThemeDefinition }) {
  const { children, store, products = [], categories = [] } = props;
  const isPreview = Boolean(props.isPreview);
  const sections = useMemo<KitSection[]>(() => {
    const saved = Array.isArray(props.sections) && props.sections.length > 0 ? props.sections : defaultSections(theme);
    return applyLiveHonestWords({ themeCode: theme.code, sections: saved, settings: props.settings, isPreview }).sections;
  }, [props.sections, props.settings, isPreview, theme]);

  // Sections that hold words or facts for the drawer and the product page, not a block of their own.
  let cartWords: KitSection = {};
  let buyWords: KitSection = {};
  let sizeGuide: KitSection = {};
  let specs: KitSection = {};
  for (const s of sections) {
    switch (s?.type) {
      case "cart_words":
        cartWords = s;
        break;
      case "product_page":
        buyWords = s;
        break;
      case "size_guide":
        sizeGuide = s;
        break;
      case "product_specs":
        specs = s;
        break;
    }
  }

  const uiStringOverrides = useMemo(() => {
    const words = sections.find((s) => s?.type === "cart_words") ?? {};
    return Object.fromEntries(
      cartDrawerWords(words)
        .filter(([value]) => str(value).trim())
        .map(([value, uiKey]) => [uiKey, str(value)])
    ) as Partial<UIStrings>;
  }, [sections]);

  const deliveryLines = list(buyWords.deliveryLines)
    .map((row) => ({ label: str(row.text).trim() }))
    .filter((row) => row.label);

  // The shared drawer and product page read their words from the settings.
  const settings = useMemo(() => {
    const base = (props.settings ?? {}) as Record<string, any>;
    return {
      ...base,
      ...(str(cartWords.title) ? { cartDrawer: { ...(base.cartDrawer ?? base.cart), title: str(cartWords.title) } } : {}),
      productPage: {
        ...base.productPage,
        ...(str(buyWords.addToCartLabel) ? { addToCartLabel: str(buyWords.addToCartLabel) } : {}),
        ...(str(buyWords.relatedHeading) ? { relatedHeading: str(buyWords.relatedHeading) } : {}),
        // Emptied by the owner = no link.
        ...(typeof buyWords.relatedLinkLabel === "string" ? { relatedCtaLabel: buyWords.relatedLinkLabel } : {}),
        ...(deliveryLines.length > 0 ? { trustRowEnabled: true, trustRowItems: deliveryLines } : {}),
      },
    };
  }, [
    props.settings,
    cartWords.title,
    buyWords.addToCartLabel,
    buyWords.relatedHeading,
    buyWords.relatedLinkLabel,
    JSON.stringify(deliveryLines),
  ]);

  // Sample sizes are already gone on a live website (applyLiveHonestWords).
  const sizeRows = list(sizeGuide.rows);
  const showSizes = sizeGuide.enabled !== false && sizeRows.length > 0;
  const extras: ProductPageExtras = {
    homeLabel: str(buyWords.homeLabel),
    shopLabel: str(buyWords.shopLabel),
    sizeGuideLabel: str(buyWords.sizeGuideLabel),
    closeLabel: str(buyWords.closeLabel),
    sizeGuideTitle: str(sizeGuide.title),
    sizeGuide: showSizes
      ? { columns: csv(sizeGuide.columns), rows: sizeRows.map((row) => [str(row.size), ...csv(row.values)]) }
      : null,
    words: {
      soldOut: str(buyWords.soldOutLabel),
      unavailable: str(buyWords.unavailableLabel),
      buyNow: str(buyWords.buyNowLabel),
      adding: str(buyWords.addingLabel),
      quantity: str(buyWords.quantityLabel),
      sku: str(buyWords.skuLabel),
      lowStock: str(buyWords.lowStockText),
      lowStockOption: str(buyWords.lowStockOptionText),
      categories: str(buyWords.categoriesLabel),
      newBadge: str(buyWords.newBadgeLabel),
      imageAlt: str(buyWords.imageAlt),
    },
    belowBuy: (product) => <ProductNotes product={product} sizeGuide={sizeGuide} specs={specs} />,
  };

  const hasPageContent = React.Children.toArray(children).length > 0;
  const body = hasPageContent
    ? children
    : sections
        .filter((s) => s && s.enabled !== false && !NOT_IN_BODY.has(s.type) && !wordSections.includes(s.type))
        .map((section, index) => {
          const key = section.id || `${section.type}-${index}`;
          const own = renderSection?.(section) ?? renderKitSection(section);
          if (!own) {
            return (
              <SectionRenderer
                key={key}
                section={section}
                products={products}
                categories={categories}
                currency={store?.currency}
                subdomain={store?.subdomain || ""}
              />
            );
          }
          return (
            <EditorSectionMarker key={key} sectionId={String(section.id || section.type)} isPreview={isPreview} section={section}>
              {own}
            </EditorSectionMarker>
          );
        });

  return (
    <ProductPageExtrasProvider value={extras}>
      <ThemeFrame
        {...props}
        themeCode={theme.code}
        settings={settings}
        sections={sections}
        header={header}
        footer={footer}
        uiStringOverrides={uiStringOverrides}
        {...(cartDrawer ? { cartDrawer } : {})}
        {...(searchPanel ? { searchPanel } : {})}
      >
        <ThemePageViewsProvider value={views ?? null}>
          <div className="kit-root">{body}</div>
        </ThemePageViewsProvider>
      </ThemeFrame>
    </ProductPageExtrasProvider>
  );
}
