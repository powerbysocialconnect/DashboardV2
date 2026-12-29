import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import CartPage from "./CartPage";
import CollectionView from "./CollectionView";
import ProductView from "./ProductView";
import WishlistView from "./WishlistView";

export const deweViews: ThemePageViews = {
  collection: CollectionView,
  product: ProductView,
  wishlist: WishlistView,
  cart: CartPage,
};
