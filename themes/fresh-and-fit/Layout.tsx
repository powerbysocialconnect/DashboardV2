"use client";

import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "./theme.css";
import { theme } from "./definition";
import Header from "./Header";
import Footer from "./Footer";
import Bag from "./Bag";
import Search from "./Search";
import CollectionView, { HomeCatalogue } from "./Catalogue";
import ProductView from "./ProductView";
import WishlistView from "./WishlistView";

export default function FreshAndFitLayout(props: ThemeLayoutProps) {
  return (
    <ShopKitLayout
      {...props}
      theme={theme}
      header={Header}
      footer={Footer}
      cartDrawer={Bag}
      searchPanel={Search}
      renderSection={(section) => {
        switch (section.type) {
          case "catalog_grid":
            return <HomeCatalogue />;
          // The search panel reads these words; nothing draws in the page body.
          case "search_overlay":
            return null;
          default:
            return null;
        }
      }}
      views={{ collection: CollectionView, product: ProductView, wishlist: WishlistView }}
    >
      {props.children}
    </ShopKitLayout>
  );
}
