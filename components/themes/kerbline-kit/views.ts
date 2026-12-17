import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import CollectionView from "./CollectionView";
import { JournalView, PostArticle } from "./Journal";
import ProductView from "./ProductView";
import WishlistView from "./WishlistView";

export const kerblineViews: ThemePageViews = {
  collection: CollectionView,
  product: ProductView,
  journal: JournalView,
  post: PostArticle,
  wishlist: WishlistView,
};
