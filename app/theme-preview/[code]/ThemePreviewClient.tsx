"use client";

import React from "react";
import Link from "next/link";
import ThemeRenderer, { ThemeShell } from "@/components/themes/ThemeRenderer";
import { PageSectionsRenderer } from "@/components/themes/sections/SectionRenderer";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { formatPrice } from "@/lib/currency";
import ProductDetailView from "@/app/store/[subdomain]/product/[id]/ProductDetailView";
import WishlistView from "@/app/store/[subdomain]/wishlist/WishlistView";

function PreviewProductPage({ product }: { product: any }) {
  const { currency } = useStorefront();
  const { addItem } = useCart();
  const { openCart } = useUI();
  const t = useUIStrings();

  if (!product) return null;

  const img = product.image_urls?.[0] || product.images?.[0];
  const isSoldOut = product.stock !== undefined && product.stock <= 0;

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-16 grid grid-cols-1 md:grid-cols-2 gap-12">
      <div className="aspect-[4/5] bg-[var(--pc-surface)] rounded-[var(--pc-radius)] overflow-hidden">
        {img ? (
          <img src={img} alt={product.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]" />
        )}
      </div>
      <div className="flex flex-col justify-center space-y-6">
        <h1 className="pc-heading text-3xl font-black uppercase tracking-tight text-[var(--pc-text)]">
          {product.name}
        </h1>
        <p className="text-xl font-bold text-[var(--pc-text)] tabular-nums">
          {formatPrice(product.price, currency)}
        </p>
        <p className="text-sm text-[var(--pc-muted)] leading-relaxed">{product.description}</p>
        <button
          type="button"
          disabled={isSoldOut}
          onClick={() => {
            addItem({
              id: product.id,
              name: product.name,
              price: product.price,
              image: img || "",
              quantity: 1,
            });
            openCart();
          }}
          className="px-8 py-4 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-xs font-bold uppercase tracking-[0.2em] disabled:opacity-50"
        >
          {isSoldOut ? t.soldOut : t.addToCart}
        </button>
      </div>
    </div>
  );
}

function PreviewCartPage() {
  const { currency } = useStorefront();
  const { items, total } = useCart();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <div className="max-w-3xl mx-auto px-6 py-16 space-y-6">
      <h1 className="pc-heading text-2xl font-black uppercase tracking-tight text-[var(--pc-text)]">
        {t.shoppingCart}
      </h1>
      {items.length === 0 ? (
        <div className="py-12 space-y-4">
          <p className="text-sm text-[var(--pc-muted)]">{t.cartEmptyTitle}</p>
          <Link
            href={getStoreLink("/collections/all")}
            className="inline-block px-6 py-3 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-xs font-bold uppercase tracking-widest"
          >
            {t.continueShopping}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="flex justify-between py-3 border-b border-[var(--pc-border)]">
              <span>{item.name} × {item.quantity}</span>
              <span>{formatPrice(item.price * item.quantity, currency)}</span>
            </div>
          ))}
          <div className="flex justify-between font-bold pt-4">
            <span>{t.total}</span>
            <span>{formatPrice(total, currency)}</span>
          </div>
          <button
            type="button"
            disabled
            className="w-full h-12 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-xs font-bold uppercase tracking-[0.2em] opacity-60 cursor-not-allowed"
          >
            Preview only
          </button>
        </div>
      )}
    </div>
  );
}

function PreviewCollectionPage({ products }: { products: any[] }) {
  const { currency } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <div className="max-w-[1600px] mx-auto px-6 py-16">
      <h1 className="pc-heading text-3xl font-black uppercase tracking-tight text-[var(--pc-text)] mb-10">
        {t.shopAll}
      </h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        {products.map((product) => {
          const img = product.image_urls?.[0] || product.images?.[0];
          return (
            <Link key={product.id} href={getStoreLink(`/product/${product.id}`)} className="block">
              <div className="aspect-[4/5] bg-[var(--pc-surface)] rounded-[var(--pc-radius)] overflow-hidden">
                {img ? (
                  <img src={img} alt={product.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]" />
                )}
              </div>
              <p className="mt-3 text-sm font-bold text-[var(--pc-text)]">{product.name}</p>
              <p className="text-sm text-[var(--pc-muted)]">{formatPrice(product.price, currency)}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function ThemePreviewClient({
  themeCode,
  page,
  productId,
  fixture,
  settings,
  sections,
}: {
  themeCode: string;
  page: string;
  productId?: string;
  fixture: any;
  settings: Record<string, unknown>;
  sections: any[];
}) {
  const selectedProduct =
    (productId && fixture.products?.find((p: any) => p.id === productId)) ||
    fixture.products?.[0];
  if (page === "home") {
    return (
      <ThemeRenderer
        themeCode={themeCode}
        store={fixture.store}
        products={fixture.products}
        categories={fixture.categories}
        headerPages={fixture.headerPages}
        footerPages={fixture.footerPages}
        settings={settings}
        sections={sections}
        isPreview
      />
    );
  }

  return (
    <ThemeShell
      themeCode={themeCode}
      store={fixture.store}
      products={fixture.products}
      categories={fixture.categories}
      headerPages={fixture.headerPages}
      footerPages={fixture.footerPages}
      settings={settings}
      sections={sections}
      isPreview
    >
      {page === "product" && selectedProduct && (
        <ProductDetailView product={selectedProduct} store={fixture.store} />
      )}
      {page === "cart" && <PreviewCartPage />}
      {page === "collection" && <PreviewCollectionPage products={fixture.products} />}
      {page === "wishlist" && <WishlistView />}
      {page === "page" && <PageSectionsRenderer sections={fixture.customPage.content_json} />}
    </ThemeShell>
  );
}
