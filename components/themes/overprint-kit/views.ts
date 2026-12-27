import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import OverprintCollectionView from "./CollectionView";
import OverprintProductView from "./ProductView";
import OverprintWishlistView from "./WishlistView";

export const overprintViews: ThemePageViews = {
  collection: OverprintCollectionView,
  product: OverprintProductView,
  wishlist: OverprintWishlistView,
};
