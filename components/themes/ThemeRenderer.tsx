"use client";

import React from "react";
import Link from "next/link";
import { CoreLayout } from "./core/CoreLayout";
import GlowingLayout from "./glowing/GlowingLayout";
import { formatPrice } from "@/lib/currency";
import { useStorefront, useStoreLink, useUIStrings } from "./shared/ThemeFrame";

function ProductCard({ product }: { product: any }) {
  const { currency } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  const mainImage = product.image_urls?.[0] || product.images?.[0];
  const isSoldOut = product.stock !== undefined && product.stock <= 0;

  return (
    <Link href={getStoreLink(`/product/${product.id}`)} className="group block cursor-pointer">
      <div className="relative w-full overflow-hidden rounded-[20px] bg-[var(--pc-surface)] transition-all duration-500 group-hover:shadow-xl">
        {mainImage ? (
          <img
            src={mainImage}
            alt={product.name}
            className="w-full h-auto min-h-[300px] object-contain md:object-cover transition-transform duration-1000 group-hover:scale-105"
          />
        ) : (
          <div className="w-full min-h-[300px] aspect-[4/5] bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]" />
        )}
        {isSoldOut && (
          <div className="absolute top-4 left-4">
            <span className="bg-[color-mix(in_srgb,var(--pc-accent)_90%,transparent)] backdrop-blur-md px-3 py-1.5 text-[10px] uppercase font-bold tracking-widest text-[var(--pc-accent-text)] rounded-lg">
              {t.soldOut}
            </span>
          </div>
        )}
      </div>
      <div className="mt-6 flex flex-col items-center text-center px-2">
        <h3 className="pc-heading text-[14px] font-bold uppercase tracking-tight text-[var(--pc-text)] leading-tight mb-2 group-hover:underline underline-offset-4">
          {product.name}
        </h3>
        <p className="text-[15px] font-black text-[var(--pc-text)] tabular-nums">
          {formatPrice(product.price, currency)}
        </p>
      </div>
    </Link>
  );
}

function CoreHomeGrid({ products = [] }: { products?: any[] }) {
  const t = useUIStrings();

  return (
    <section className="max-w-[1600px] mx-auto py-12 md:py-24 px-4 md:px-8 lg:px-12">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 md:gap-x-8 gap-y-16 lg:gap-y-24">
        {products.length > 0 ? (
          products.slice(0, 12).map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))
        ) : (
          <div className="col-span-full py-40 text-center border-t border-[var(--pc-border)]">
            <p className="text-[var(--pc-muted)] font-serif text-2xl italic tracking-wide">
              {t.noProductsCatalog}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function CoreThemeRenderer({
  store,
  products = [],
  categories = [],
  headerPages = [],
  footerPages = [],
  settings = {},
  sections = [],
  sectionOverrides = [],
}: any) {
  return (
    <CoreLayout
      store={store}
      products={products}
      categories={categories}
      headerPages={headerPages}
      footerPages={footerPages}
      settings={settings}
      sections={sections}
      sectionOverrides={sectionOverrides}
    >
      <CoreHomeGrid products={products} />
    </CoreLayout>
  );
}

const THEME_COMPONENTS: Record<string, React.ComponentType<any>> = {
  core: CoreThemeRenderer,
  glowing: GlowingLayout,
};

export function ThemeShell({
  themeCode = "core",
  store,
  products = [],
  categories = [],
  headerPages = [],
  footerPages = [],
  settings = {},
  sections = [],
  sectionOverrides = [],
  children,
}: any) {
  const code = String(themeCode || "core").toLowerCase();

  if (code === "glowing") {
    return (
      <GlowingLayout
        store={store}
        products={products}
        categories={categories}
        headerPages={headerPages}
        footerPages={footerPages}
        settings={settings}
        sections={sections}
      >
        {children}
      </GlowingLayout>
    );
  }

  return (
    <CoreLayout
      store={store}
      products={products}
      categories={categories}
      headerPages={headerPages}
      footerPages={footerPages}
      settings={settings}
      sections={sections}
      sectionOverrides={sectionOverrides}
    >
      {children}
    </CoreLayout>
  );
}

export default function ThemeRenderer(props: any) {
  const code = String(props?.themeCode || "core").toLowerCase();
  const Component = THEME_COMPONENTS[code] || CoreThemeRenderer;

  return <Component {...props} />;
}
