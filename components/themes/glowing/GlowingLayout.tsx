"use client";

import React from "react";
import Link from "next/link";
import { Menu, Search, ShoppingBag } from "lucide-react";
import { CartProvider, useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { UIProvider, useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { CartDrawer, NavSidebar, SearchOverlay } from "@/components/themes/core/CoreLayout";
import { formatPrice } from "@/lib/currency";
import {
  STOREFRONT_LOGO_FOOTER_CLASSES,
  STOREFRONT_LOGO_HEADER_CLASSES,
} from "@/components/themes/core/storefrontLogo";

function GlowingHeader({
  store,
  headerPages = [],
  subdomain = "",
}: {
  store: any;
  headerPages?: { title: string; slug: string }[];
  subdomain?: string;
}) {
  const { openCart, openSidebar, openSearch } = useUI();
  const { items } = useCart();
  const totalCount = items.reduce((sum, item) => sum + (item.quantity || 1), 0);

  const getStoreLink = (path: string) => {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    return subdomain ? `/store/${subdomain}${cleanPath}` : cleanPath;
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#111111]/10 bg-[#F5F1EB]/95 backdrop-blur-md">
      <div className="bg-[#111111] text-[#F5F1EB] text-[11px] tracking-[0.2em] uppercase text-center py-2 px-4">
        Complimentary shipping on orders over $75
      </div>
      <div className="max-w-7xl mx-auto h-16 md:h-20 px-4 md:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={openSidebar}
            aria-label="Open menu"
            className="p-2 -ml-2 text-[#111111] hover:opacity-60 transition-opacity"
          >
            <Menu className="w-5 h-5" />
          </button>
          <nav className="hidden md:flex items-center gap-6">
            {headerPages.slice(0, 4).map((page) => (
              <Link
                key={page.slug}
                href={getStoreLink(`/${page.slug}`)}
                className="text-xs uppercase tracking-[0.18em] text-[#111111]/75 hover:text-[#111111] transition-colors"
              >
                {page.title}
              </Link>
            ))}
          </nav>
        </div>

        <Link href={getStoreLink("/")} className="flex items-center justify-center">
          {store.logo_url ? (
            <img src={store.logo_url} alt={store.name} className={STOREFRONT_LOGO_HEADER_CLASSES} />
          ) : (
            <span className="font-serif text-xl md:text-2xl tracking-[0.18em] uppercase text-[#111111]">
              {store.name}
            </span>
          )}
        </Link>

        <div className="flex items-center gap-2 md:gap-4">
          <button
            type="button"
            onClick={openSearch}
            aria-label="Search products"
            className="p-2 text-[#111111] hover:opacity-60 transition-opacity"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={openCart}
            aria-label="Open cart"
            className="relative p-2 text-[#111111] hover:opacity-60 transition-opacity"
          >
            <ShoppingBag className="w-5 h-5" />
            {totalCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C8B28A] text-[#111111] text-[10px] font-bold flex items-center justify-center">
                {totalCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

export default function GlowingLayout({
  store,
  products = [],
  categories = [],
  headerPages = [],
  footerPages = [],
  settings = {},
  sections = [],
  children,
}: any) {
  const currency = store?.currency || "GBP";
  const subdomain = store?.subdomain || "";
  const bg = settings?.backgroundColor || "#F5F1EB";
  const accent = settings?.accentColor || "#C8B28A";

  const heroSection = sections.find((s: any) => s.type === "hero");
  const brandSection = sections.find((s: any) => s.type === "brand_statement");

  const getStoreLink = (path: string) => {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    return subdomain ? `/store/${subdomain}${cleanPath}` : cleanPath;
  };

  return (
    <CartProvider subdomain={subdomain}>
      <UIProvider>
        <div
          className="min-h-screen flex flex-col text-[#111111] selection:bg-[#C8B28A]/40"
          style={{ backgroundColor: bg }}
        >
          <GlowingHeader store={store} headerPages={headerPages} subdomain={subdomain} />
          <CartDrawer currency={currency} subdomain={subdomain} storeId={store.id} />
          <SearchOverlay products={products} currency={currency} subdomain={subdomain} />
          <NavSidebar
            storeName={store.name}
            headerPages={headerPages}
            subdomain={subdomain}
            socialLinks={store.social_links || {}}
          />

          <main className="flex-1">
            {children ? (
              children
            ) : (
              <>
            {/* Editorial Hero */}
            <section className="border-b border-[#111111]/10 bg-[#EDE8E0]">
              <div className="max-w-7xl mx-auto px-4 md:px-8 py-16 md:py-24 grid md:grid-cols-2 gap-10 items-center">
                <div className="space-y-6">
                  <span
                    className="inline-block text-[11px] uppercase tracking-[0.25em] px-3 py-1 rounded-full border border-[#111111]/20"
                    style={{ backgroundColor: `${accent}33` }}
                  >
                    New Collection
                  </span>
                  <h1 className="font-serif text-4xl md:text-6xl leading-[1.08] tracking-tight text-[#111111]">
                    {heroSection?.title || `Curated essentials by ${store.name}`}
                  </h1>
                  <p className="text-base md:text-lg text-[#111111]/70 max-w-lg leading-relaxed">
                    {heroSection?.subtitle ||
                      store.description ||
                      "Thoughtfully crafted pieces designed to elevate your everyday ritual."}
                  </p>
                  <div className="pt-2">
                    <a
                      href="#catalog"
                      className="inline-flex items-center justify-center px-8 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] bg-[#111111] text-[#F5F1EB] hover:bg-[#111111]/85 transition-colors rounded-full"
                    >
                      {heroSection?.ctaLabel || "Shop Collection"}
                    </a>
                  </div>
                </div>
                <div className="rounded-3xl bg-[#F5F1EB] border border-[#111111]/10 p-6 md:p-8">
                  <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#E3DCD0] flex items-center justify-center">
                    {products[0]?.image_urls?.[0] || products[0]?.images?.[0] ? (
                      <img
                        src={products[0].image_urls?.[0] || products[0].images?.[0]}
                        alt={products[0].name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center p-8">
                        <p className="font-serif italic text-2xl text-[#111111]/60">{store.name}</p>
                        <p className="text-xs uppercase tracking-[0.2em] text-[#111111]/45 mt-2">
                          Editorial Storefront
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Brand Statement */}
            <section className="py-12 md:py-16 border-b border-[#111111]/10">
              <div className="max-w-3xl mx-auto px-4 text-center space-y-3">
                <h2 className="font-serif italic text-2xl md:text-3xl text-[#111111]">
                  {brandSection?.heading || '"Elevated quality, crafted for daily life"'}
                </h2>
                <p className="text-sm md:text-base text-[#111111]/65 leading-relaxed">
                  {brandSection?.body ||
                    "Every item in our catalog is selected for lasting craftsmanship, clean materials, and timeless design."}
                </p>
              </div>
            </section>

            {/* Categories Strip */}
            {categories.length > 0 && (
              <section className="max-w-7xl mx-auto px-4 md:px-8 pt-12">
                <div className="flex flex-wrap gap-2 justify-center">
                  {categories.map((cat: any) => (
                    <span
                      key={cat.id}
                      className="px-4 py-1.5 rounded-full text-xs uppercase tracking-[0.15em] bg-[#EDE8E0] border border-[#111111]/10 text-[#111111]/80"
                    >
                      {cat.name}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Editorial Product Grid */}
            <section id="catalog" className="max-w-7xl mx-auto px-4 md:px-8 py-14 md:py-20">
              <div className="flex items-end justify-between mb-10 border-b border-[#111111]/10 pb-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-[#111111]/55">
                    Collection
                  </p>
                  <h2 className="font-serif text-3xl md:text-4xl text-[#111111] mt-1">
                    Featured Products
                  </h2>
                </div>
                <span className="text-xs text-[#111111]/60">{products.length} items</span>
              </div>

              {products.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 md:gap-8">
                  {products.slice(0, 12).map((product: any) => {
                    const img =
                      product.image_urls?.[0] ||
                      product.images?.[0] ||
                      "https://via.placeholder.com/600x800?text=No+Image";
                    const soldOut = product.stock !== undefined && product.stock <= 0;
                    const href = subdomain
                      ? `/store/${subdomain}/product/${product.id}`
                      : `/product/${product.id}`;

                    return (
                      <Link key={product.id} href={href} className="group block">
                        <div className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-[#EDE8E0] border border-[#111111]/10">
                          <img
                            src={img}
                            alt={product.name}
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                          {soldOut && (
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#111111] text-[#F5F1EB] text-[10px] uppercase tracking-widest">
                              Sold out
                            </span>
                          )}
                        </div>
                        <div className="mt-3 space-y-1">
                          <h3 className="font-serif text-lg text-[#111111] group-hover:underline underline-offset-4">
                            {product.name}
                          </h3>
                          <p className="text-sm font-medium text-[#111111]/75">
                            {formatPrice(product.price, currency)}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="py-24 text-center rounded-3xl bg-[#EDE8E0]/60 border border-[#111111]/10">
                  <p className="font-serif italic text-2xl text-[#111111]/55">
                    Products coming soon.
                  </p>
                </div>
              )}
            </section>
              </>
            )}
          </main>

          <footer className="border-t border-[#111111]/10 bg-[#EDE8E0] py-16">
            <div className="max-w-4xl mx-auto px-4 text-center space-y-6">
              <div className="flex justify-center">
                {store.logo_url ? (
                  <img
                    src={store.logo_url}
                    alt={store.name}
                    className={STOREFRONT_LOGO_FOOTER_CLASSES}
                  />
                ) : (
                  <span className="font-serif text-xl tracking-[0.2em] uppercase text-[#111111]">
                    {store.name}
                  </span>
                )}
              </div>
              {footerPages.length > 0 && (
                <div className="flex flex-wrap justify-center gap-6">
                  {footerPages.map((page: { title: string; slug: string }) => (
                    <Link
                      key={page.slug}
                      href={getStoreLink(`/${page.slug}`)}
                      className="text-xs uppercase tracking-[0.18em] text-[#111111]/70 hover:text-[#111111]"
                    >
                      {page.title}
                    </Link>
                  ))}
                </div>
              )}
              <p className="text-[11px] uppercase tracking-[0.25em] text-[#111111]/50">
                &copy; {new Date().getFullYear()} {store.name} &mdash; Glowing Theme
              </p>
            </div>
          </footer>
        </div>
      </UIProvider>
    </CartProvider>
  );
}
