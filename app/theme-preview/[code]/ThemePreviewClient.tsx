"use client";

import React, { startTransition, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ThemeRenderer, { ThemeShell } from "@/components/themes/ThemeRenderer";
import { PageViewSlot } from "@/components/themes/shared/pageViews";
import { PageSectionsRenderer } from "@/components/themes/sections/SectionRenderer";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { formatPrice } from "@/lib/currency";
import ProductDetailView from "@/app/store/[subdomain]/product/[id]/ProductDetailView";
import { getThemeByCode } from "@/lib/themes/registry";
import { EDITOR_MESSAGE_TYPES, isEditorPreviewContext } from "@/lib/themes/editorPreviewBridge";
import { parseEditorDraftMessage, resolvePreviewDraft, type EditorDraft } from "@/lib/themes/previewDraft";
import { sanitizePreviewLogoUrl } from "@/lib/themes/previewAccess";
import { withCategoryNames } from "@/lib/themes/showcase";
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
  const { currency, themeDef } = useStorefront();
  const bagWords = themeDef?.editableSections.some((s) => s.id === "cart_words") ? "cart_words" : undefined;
  const { items, total } = useCart();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();

  return (
    <div className="max-w-3xl mx-auto px-6 py-16 space-y-6" data-editor-section={bagWords}>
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

/**
 * The theme editor's unsaved changes. Each one arrives as a message and renders in place, so the
 * preview never reloads. Only works inside the editor's own same-origin iframe.
 */
function useEditorDraft(themeCode: string, enabled: boolean, waitForDraft: boolean) {
  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [waiting, setWaiting] = useState(enabled && waitForDraft);

  useEffect(() => {
    if (!enabled || !isEditorPreviewContext(true)) {
      setWaiting(false);
      return;
    }
    const origin = window.location.origin;
    let askTimer = 0;
    let giveUp = 0;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== window.parent) return;
      const next = parseEditorDraftMessage(event.data, themeCode);
      if (!next) return;
      // The first draft has arrived, so stop asking for it.
      window.clearInterval(askTimer);
      window.clearTimeout(giveUp);
      // A transition keeps typing smooth: a newer edit replaces a render that has not finished.
      startTransition(() => {
        setDraft(next);
        setWaiting(false);
      });
    };
    window.addEventListener("message", onMessage);
    // The editor may not be listening yet when this preview starts, so ask again until a draft comes.
    const ask = () => window.parent.postMessage({ type: EDITOR_MESSAGE_TYPES.READY }, origin);
    ask();
    askTimer = window.setInterval(ask, 500);
    // Never wait forever: after 8 s show the saved settings. A draft that arrives later still replaces them.
    giveUp = window.setTimeout(() => {
      // Nobody answered in time: stop asking, so the timer does not run for as long as the page is open.
      window.clearInterval(askTimer);
      setWaiting(false);
    }, 8000);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(askTimer);
      window.clearTimeout(giveUp);
    };
  }, [themeCode, enabled]);

  return { draft, waiting };
}

export function ThemePreviewClient({
  themeCode,
  page,
  productId,
  fixture: savedFixture,
  settings: savedSettings,
  sections: savedSections,
  bookingsLive = false,
  acceptsDraft = false,
  waitForDraft = false,
  trustedDraft = false,
}: {
  themeCode: string;
  page: string;
  productId?: string;
  fixture: any;
  settings: Record<string, unknown>;
  sections: any[];
  /** The website takes bookings right now, so the Book link and buttons show here as on the website. */
  bookingsLive?: boolean;
  /** The visitor may preview unsaved changes of this store. */
  acceptsDraft?: boolean;
  /** Opened by the theme editor: show nothing until its first draft arrives, so defaults never flash. */
  waitForDraft?: boolean;
  /** Admins skip draft validation, the same as for a draft in the address. */
  trustedDraft?: boolean;
}) {
  const { draft, waiting } = useEditorDraft(themeCode, acceptsDraft, waitForDraft);

  const rendered = useMemo(() => {
    const themeDef = draft ? getThemeByCode(themeCode) : null;
    return draft && themeDef
      ? resolvePreviewDraft(themeDef, draft, trustedDraft)
      : { settings: savedSettings, sections: savedSections };
  }, [draft, themeCode, trustedDraft, savedSettings, savedSections]);
  const { sections } = rendered;
  const settings = useMemo<Record<string, unknown>>(
    () => (bookingsLive ? { ...rendered.settings, bookingsLive } : rendered.settings),
    [rendered.settings, bookingsLive]
  );

  const draftLogoUrl = sanitizePreviewLogoUrl(draft?.logoUrl);
  const fixture = useMemo(
    () =>
      draftLogoUrl
        ? { ...savedFixture, store: { ...savedFixture.store, logo_url: draftLogoUrl } }
        : savedFixture,
    [savedFixture, draftLogoUrl]
  );

  if (waiting) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center p-6 text-center">
        <p className="text-sm text-muted-foreground">Loading your preview…</p>
      </div>
    );
  }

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
        projects={fixture.projects}
        posts={fixture.posts}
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
      projects={fixture.projects}
      posts={fixture.posts}
      isPreview
    >
      {page === "product" && selectedProduct && (
        <ProductDetailView product={withCategoryNames(selectedProduct, fixture.categories)} store={fixture.store} />
      )}
      {page === "cart" && (
        <PageViewSlot view="cart" data={{ store: fixture.store, subdomain: fixture.store?.subdomain ?? "" }}>
          <PreviewCartPage />
        </PageViewSlot>
      )}
      {page === "collection" && (
        <PageViewSlot view="collection" data={{ slug: "all", title: "", products: fixture.products ?? [] }}>
          <PreviewCollectionPage products={fixture.products} />
        </PageViewSlot>
      )}
      {page === "blog" && (
        <PageViewSlot view="journal" data={{ posts: fixture.posts ?? [], categories: [], activeCategory: null, page: 1, totalPages: 1 }} />
      )}
      {page === "post" && fixture.posts?.[0] && (
        <PageViewSlot
          view="post"
          data={{
            post: {
              ...fixture.posts[0],
              coverUrl: fixture.posts[0].pageCoverUrl || fixture.posts[0].coverUrl,
              bodyHtml: fixture.posts[0].bodyHtml || "",
              tags: [],
              seoTitle: "",
              seoDescription: "",
              shareImageUrl: "",
              updatedAt: fixture.posts[0].publishedAt,
            },
            more: fixture.posts.slice(1, 4),
            url: "",
          }}
        />
      )}
      {fixture.demoPages?.[page] && <PageSectionsRenderer sections={fixture.demoPages[page]} singleTitle={["repvale", "pegandgable", "stillblock"].includes(themeCode)} />}
      {page === "wishlist" && <WishlistView />}
      {page === "page" && <PageSectionsRenderer sections={fixture.customPage.content_json} title={fixture.customPage.title} singleTitle={["repvale", "pegandgable", "stillblock"].includes(themeCode)} />}
    </ThemeShell>
  );
}
