import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import CartPage from "./CartPage";
import CollectionView from "./CollectionView";
import ContactPage from "./ContactPage";
import { JournalView, PostArticle } from "./Journal";
import ProductView from "./ProductView";
import StoryPage from "./StoryPage";

export const lucintricViews: ThemePageViews = {
  collection: CollectionView,
  product: ProductView,
  contact: ContactPage,
  journal: JournalView,
  post: PostArticle,
  story: StoryPage,
  cart: CartPage,
};
