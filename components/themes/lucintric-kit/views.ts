import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import CartPage from "./CartPage";
import CollectionView from "./CollectionView";
import ContactPage from "./ContactPage";
import ProductView from "./ProductView";

export const lucintricViews: ThemePageViews = {
  collection: CollectionView,
  product: ProductView,
  contact: ContactPage,
  cart: CartPage,
};
