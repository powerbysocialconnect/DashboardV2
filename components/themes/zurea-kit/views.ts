import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import ZureaCollectionView from "./CollectionView";
import ZureaProductView from "./ProductView";
import ZureaWishlistView from "./WishlistView";
import ZureaCartPage from "./CartPage";

export const zureaViews: ThemePageViews = {
  collection: ZureaCollectionView,
  product: ZureaProductView,
  wishlist: ZureaWishlistView,
  cart: ZureaCartPage,
};
