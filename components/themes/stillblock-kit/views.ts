/** The store pages Stillblock draws itself. */
import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import CollectionView from "./Catalogue";
import ProductView from "./ProductView";
import WishlistView from "./WishlistView";

export const STILLBLOCK_VIEWS: ThemePageViews = { collection: CollectionView, product: ProductView, wishlist: WishlistView };
