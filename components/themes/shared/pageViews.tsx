"use client";

/**
 * Pages a theme may draw its own way. The store route (or the preview) passes the data and
 * the page it always drew as children; a theme without its own view keeps that page.
 */
import { createContext, useContext, type ComponentType, type ReactNode } from "react";
import type { BlogListViewProps } from "@/components/blog/BlogListView";
import type { PostViewProps } from "@/components/blog/PostView";

export interface PageViewData {
  collection: {
    /** Address slug: a category, "all" or "sale". */
    slug: string;
    /** Category or sale name; empty for the whole catalogue. */
    title: string;
    products: any[];
  };
  /** The same props the shared product page gets. */
  product: {
    product: any;
    store: any;
    subdomain?: string;
    storeCustomContent?: any;
    storeTabs?: any[] | null;
  };
  /** The blog list, on the main page and on a category. */
  journal: BlogListViewProps;
  post: PostViewProps;
  /** Owner page parts: picture and text, and the contact form. */
  story: { section: Record<string, any> };
  contact: { section: Record<string, any> };
  /**
   * Saved products, newest first. `ready` is false until this device's list has loaded.
   * `goneIds`: saved items the store confirmed it no longer lists. `failed`: a lookup did not
   * go through, so some saved items may be missing from `products`.
   */
  wishlist: { products: any[]; ready: boolean; goneIds?: string[]; failed?: boolean };
  /** The full bag page. */
  cart: { store: any; subdomain: string };
}

export type ThemePageViews = { [K in keyof PageViewData]?: ComponentType<PageViewData[K]> };

const PageViewsContext = createContext<ThemePageViews | null>(null);

export const ThemePageViewsProvider = PageViewsContext.Provider;

export function usePageView<K extends keyof PageViewData>(view: K): ComponentType<PageViewData[K]> | undefined {
  return useContext(PageViewsContext)?.[view] as ComponentType<PageViewData[K]> | undefined;
}

export function PageViewSlot<K extends keyof PageViewData>({
  view,
  data,
  children,
}: {
  view: K;
  data: PageViewData[K];
  children?: ReactNode;
}) {
  const View = usePageView(view) as ComponentType<any> | undefined;
  return View ? <View {...(data as object)} /> : <>{children}</>;
}
