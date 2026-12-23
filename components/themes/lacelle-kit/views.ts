import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import CollectionView from "./CollectionView";
import ProductView from "./ProductView";
import WishlistView from "./WishlistView";
import { LacelleJournalView, LacellePostView } from "./BlogViews";

export const LACELLE_VIEWS: ThemePageViews = {
  collection: CollectionView,
  product: ProductView,
  wishlist: WishlistView,
  journal: LacelleJournalView,
  post: LacellePostView,
};
