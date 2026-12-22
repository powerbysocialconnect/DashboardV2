"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ProductCard } from "@/components/themes/sections/featured_products";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { PageViewSlot } from "@/components/themes/shared/pageViews";
import { useWishlist } from "@/lib/wishlist/useWishlist";

/**
 * Saved products for this device. Products the store has removed or hidden
 * simply drop out: the storefront catalog and the headless API only return
 * live products.
 */
export default function WishlistView() {
  const { store, products: catalog, currency } = useStorefront();
  const wishlist = useWishlist(store?.id);
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const [fetched, setFetched] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);
  // The server cannot see this device's saved list; wait for the browser before showing "empty".
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const catalogById = useMemo(() => {
    const map: Record<string, any> = {};
    for (const p of catalog || []) if (p?.id) map[p.id] = p;
    return map;
  }, [catalog]);

  // The catalog holds the newest 200 products; fetch any saved ones beyond that.
  const missing = useMemo(
    () => wishlist.ids.filter((id) => !catalogById[id] && !(id in fetched)),
    [wishlist.ids, catalogById, fetched]
  );

  useEffect(() => {
    if (!store?.id || missing.length === 0) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/headless/stores/${store.id}/products?ids=${missing.map(encodeURIComponent).join(",")}&limit=100`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((body: { products?: any[] } | null) => {
        if (cancelled) return;
        const next: Record<string, any> = {};
        // Remember misses so we don't refetch: null is "not listed any more", false is "lookup failed".
        const found = Array.isArray(body?.products) ? body.products : null;
        for (const id of missing) next[id] = found ? null : false;
        for (const p of found || []) if (p?.id) next[p.id] = p;
        setFetched((prev) => ({ ...prev, ...next }));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [store?.id, missing]);

  // Newest saved first.
  const items = wishlist.ids
    .slice()
    .reverse()
    .map((id) => catalogById[id] || fetched[id])
    .filter(Boolean);

  const goneIds = wishlist.ids.filter((id) => !catalogById[id] && fetched[id] === null);
  const failed = wishlist.ids.some((id) => !catalogById[id] && fetched[id] === false);

  const ready = mounted && !(items.length === 0 && loading && missing.length > 0);

  return (
    <PageViewSlot view="wishlist" data={{ products: items, ready, goneIds, failed }}>
    <section data-pc-wishlist-page className="mx-auto w-full max-w-[1600px] px-4 py-10 md:px-8 md:py-16 lg:px-12">
      <h1 className="pc-heading mb-8 text-3xl text-[var(--pc-text)] md:mb-12 md:text-4xl">{t.wishlist}</h1>

      {!mounted ? (
        <div className="min-h-[240px]" aria-busy="true" data-pc-wishlist-loading />
      ) : items.length === 0 && !(loading && missing.length > 0) ? (
        <div className="border-t border-[var(--pc-border)] py-16 text-center">
          <p className="pc-heading text-xl text-[var(--pc-text)]">{t.wishlistEmptyTitle}</p>
          <p className="mt-2 text-[15px] text-[var(--pc-muted)]">{t.wishlistEmptyDescription}</p>
          <Link
            href={getStoreLink("/collections/all")}
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-[var(--pc-radius)] bg-[var(--pc-accent)] px-6 text-[14px] font-semibold text-[var(--pc-accent-text)]"
          >
            {t.continueShopping}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-8 lg:grid-cols-4">
          {items.map((product: any) => (
            <ProductCard key={product.id} product={product} currency={currency} showQuickAdd cardLayout="left" quickAddLabel={t.addToCart} />
          ))}
        </div>
      )}
    </section>
    </PageViewSlot>
  );
}
