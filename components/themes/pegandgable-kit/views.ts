/** The store pages Peg & Gable draws itself. */
import type { ThemePageViews } from "@/components/themes/shared/pageViews";
import ProductView from "./ProductView";
import CollectionView from "./CollectionView";
import { JournalView, PostArticle } from "./Journal";
import StoryPage from "./StoryPage";
import ContactPage from "./ContactPage";
import WishlistPage from "./WishlistPage";

export const PEGANDGABLE_VIEWS: ThemePageViews = { collection: CollectionView, product: ProductView, journal: JournalView, post: PostArticle, story: StoryPage, contact: ContactPage, wishlist: WishlistPage };
