/** The store pages REPVALE draws itself. */
import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import ProductView from "./ProductView";
import CollectionView from "./CollectionView";

export const REPVALE_VIEWS: ThemePageViews = { collection: CollectionView, product: ProductView };
