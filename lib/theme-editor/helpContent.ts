export const THEME_EDITOR_GLOSSARY = {
  Section: "Part of the page",
  Block: "Item",
  "Repeater item": "Item",
  Template: "Page type",
  Anchor: "Jump link",
  "Anchor ID": "Jump link",
  Slug: "Web address",
  Handle: "Web address",
  Token: "Theme colour or font",
  Collection: "Category",
} as const;

export type ThemeEditorHelpKey =
  | "section.announcement_bar"
  | "section.header"
  | "section.hero"
  | "section.brand_statement"
  | "section.service_features"
  | "section.logo_cloud"
  | "section.promo_tiles"
  | "section.featured_products"
  | "section.category_grid"
  | "section.newsletter"
  | "section.social_gallery"
  | "section.footer"
  | "section.clients"
  | "section.about_intro"
  | "section.selected_work"
  | "section.services"
  | "section.band"
  | "section.reviews"
  | "section.profile"
  | "section.pinned_item"
  | "section.media_embed"
  | "section.catalog"
  | "section.share_stall"
  | "section.shop_page"
  | "section.cart_page"
  | "section.wishlist_page"
  | "section.item_page"
  | "section.promo_banner"
  | "section.ticker_strip"
  | "section.section_photos"
  | "section.page_background"
  | "section.latest_posts"
  | "section.cta"
  | "section.about_page"
  | "section.skills"
  | "section.experience"
  | "section.services_page"
  | "section.service_detail"
  | "section.process"
  | "section.faq"
  | "section.work_page"
  | "section.project_page"
  | "section.contact_page"
  | "section.blog_page"
  | "section.blog_post_page"
  | "section.promotional_banner"
  | "section.testimonials"
  | "section.trust"
  | "section.featured"
  | "section.recent_projects"
  | "section.areas"
  | "section.why_us"
  | "section.projects"
  | "section.reviews_quote"
  | "section.kerbline_hero"
  | "section.kerbline_featured"
  | "section.kerbline_categories"
  | "section.overprint_drops"
  | "section.overprint_collections"
  | "section.overprint_second_pass"
  | "section.overprint_story"
  | "section.overprint_classics"
  | "section.overprint_logos"
  | "section.overprint_promo_popup"
  | "section.overprint_lookbook"
  | "section.overprint_colours"
  | "section.zurea_hero"
  | "section.zurea_promos"
  | "section.zurea_featured_products"
  | "section.related_products"
  | "section.complete_the_look"
  | "section.zurea_colours"
  | "section.search_overlay"
  | "section.marquee_strip"
  | "section.category_tiles"
  | "section.quality_banner"
  | "section.studio_social"
  | "section.product_shelf"
  | "section.category_circles"
  | "section.hero_wordmark"
  | "section.brand_strip"
  | "section.countdown_banners"
  | "section.utility_bar"
  | "section.catalog_cta"
  | "section.cart_drawer"
  | "section.pairings"
  | "section.product_main"
  | "section.product_card"
  | "section.product_accordions"
  | "section.sticky_buy_bar"
  | "section.contact"
  | "section.breadcrumb"
  | "section.category_nav"
  | "section.shelf_new"
  | "section.shelf_serums"
  | "section.shelf_hair"
  | "section.shelf_body"
  | "section.wordmark_divider"
  | "section.collection_promo"
  | "section.image_text"
  | "section.campaign_banner"
  | "section.split_hero"
  | "section.trust_bar"
  | "section.materials"
  | "section.home_reviews"
  | "section.product_slider"
  | "section.editorial_pair"
  | "section.collection_grid"
  | "section.product_page"
  | "section.size_guide"
  | "section.product_specs"
  | "section.cart_words"
  | "section.crown_hero"
  | "section.crown_strip1"
  | "section.crown_strip2"
  | "section.crown_strip3"
  | "section.crown_tiles"
  | "section.crown_bestsellers"
  | "section.crown_split"
  | "section.crown_values"
  | "section.crown_collage"
  | "section.crown_statement"
  | "section.crown_featured"
  | "section.crown_banner"
  | "section.crown_blog"
  | "section.crown_newsletter"
  | "section.crown_instagram"
  | "section.crown_points"
  | "section.crown_goodtoknow"
  | "section.crown_added"
  | "section.dewe_hero"
  | "section.dewe_bestsellers"
  | "section.dewe_philosophy"
  | "section.dewe_routine"
  | "section.dewe_benefits"
  | "section.dewe_product_routine"
  | "section.wishlist_words"
  | "section.product_cards"
  | "section.collection_page"
  | "section.journal_page"
  | "section.story_page"
  | "section.contact_words"
  | "section.catalog_grid"
  | "section.story"
  | "section.menu_preview"
  | "section.pillars"
  | "section.gallery"
  | "section.banner"
  | "section.menu_hero"
  | "section.menu_allergens"
  | "section.menu_banner"
  | "section.about_hero"
  | "section.about_story"
  | "section.about_team"
  | "section.about_pillars"
  | "section.about_gallery"
  | "section.about_banner"
  | "section.visit_hero"
  | "section.visit_booking"
  | "section.visit_map"
  | "section.visit_faq"
  | "section.visit_banner"
  | "section.contact_hero"
  | "section.contact_form"
  | "section.contact_help"
  | "section.contact_faq"
  | "section.hype_row"
  | "section.hype_row_2"
  | "section.hype_row_3"
  | "section.collections_edit"
  | "section.irl_looks"
  | "section.it_girl_hero"
  | "section.it_girl_categories"
  | "section.it_girl_new_arrivals"
  | "section.it_girl_feature_banner"
  | "section.it_girl_best_sellers"
  | "section.it_girl_shop_the_look"
  | "section.it_girl_story"
  | "section.onyx_hero"
  | "section.onyx_strip"
  | "section.onyx_tiles"
  | "section.onyx_triptych"
  | "section.onyx_products"
  | "section.onyx_social"
  | "section.onyx_mailing"
  | "section.onyx_product"
  | "section.onyx_details"
  | "section.onyx_sticky"
  | "section.onyx_finish"
  | "section.onyx_pairings"
  | "section.onyx_collection"
  | "section.onyx_card"
  | "section.onyx_search"
  | "section.onyx_bag"
  | "section.onyx_wishlist"
  | "section.onyx_journal"
  | "panel.theme_settings";

export interface ThemeEditorHelpContent {
  title: string;
  text: string;
}

const productRowHelp: ThemeEditorHelpContent = {
  title: "Row of products",
  text: "Show your newest products, pick a category, or choose products yourself. Give the row a name that matches what shoppers will see.",
};

export const THEME_EDITOR_HELP: Record<ThemeEditorHelpKey, ThemeEditorHelpContent> = {
  "section.split_hero": {
    title: "Main picture area",
    text: "The large pictures and the message at the top of your home page. Use clear photos and describe each one for people using screen readers.",
  },
  "section.trust_bar": {
    title: "Reassurance strip",
    text: "Short promises such as delivery and returns. Only write ones your store really keeps.",
  },
  "section.materials": {
    title: "Material pictures",
    text: "Two large pictures that lead shoppers to what things are made of. Check that each link opens the right page.",
  },
  "section.home_reviews": {
    title: "Customer words",
    text: "Only add quotes real customers gave you, with permission. The sample quotes never show on your live store.",
  },
  "section.product_slider": {
    title: "Sliding row of products",
    text: "A row of products shoppers can swipe through. Show your newest ones or pick them yourself.",
  },
  "section.editorial_pair": {
    title: "Two large photos",
    text: "A pair of photos with a short caption and link. Link each one to what it shows.",
  },
  "section.collection_grid": {
    title: "Category pictures",
    text: "Pictures that lead shoppers to your categories. Check that each link opens the right one.",
  },
  "section.product_page": {
    title: "Product page",
    text: "The words and layout around each product. Only write delivery and returns lines that are true for your store.",
  },
  "section.size_guide": {
    title: "Size guide",
    text: "The size table and fit notes on product pages. Replace the sample measurements with your own.",
  },
  "section.product_specs": {
    title: "Product facts",
    text: "Short facts such as fabric and care. Check that they are true for what you sell.",
  },
  "section.crown_hero": {
    title: "Main photo",
    text: "The full-width photo and headline at the top of your home page.",
  },
  "section.crown_strip1": {
    title: "Moving strip",
    text: "A line of words that scrolls across the page. Keep the words true for your store.",
  },
  "section.crown_strip2": {
    title: "Moving strip",
    text: "A line of words that scrolls across the page. Keep the words true for your store.",
  },
  "section.crown_strip3": {
    title: "Moving strip",
    text: "A line of words that scrolls across the page. Keep the words true for your store.",
  },
  "section.crown_tiles": {
    title: "Category pictures",
    text: "Three pictures that lead to your categories. A category with no products leads to all products.",
  },
  "section.crown_bestsellers": {
    title: "Product row",
    text: "Pick which products show in this row: the newest, one category, or your own choice.",
  },
  "section.crown_split": {
    title: "Photo with text",
    text: "A photo beside a heading, a paragraph and a button.",
  },
  "section.crown_values": {
    title: "Icon columns",
    text: "Short points with an icon. Keep them true for your store.",
  },
  "section.crown_collage": {
    title: "Look collage",
    text: "Three photos and one card with words and a button.",
  },
  "section.crown_statement": {
    title: "Brand statement",
    text: "A centred heading and paragraph. {brand} becomes your store name.",
  },
  "section.crown_featured": {
    title: "Featured product",
    text: "Pick one product to show with its price and an add button.",
  },
  "section.crown_banner": {
    title: "Wide banner",
    text: "A full-width photo with words and a button in the middle.",
  },
  "section.crown_blog": {
    title: "Latest posts",
    text: "Your newest blog posts. The sample posts show in the preview only.",
  },
  "section.crown_newsletter": {
    title: "Newsletter",
    text: "An email sign-up. Addresses are saved to your Subscribers.",
  },
  "section.crown_instagram": {
    title: "Instagram row",
    text: "Up to six square photos, each with an optional link.",
  },
  "section.crown_points": {
    title: "Product highlights",
    text: "Three icons under the product words. Keep them true for your products.",
  },
  "section.crown_goodtoknow": {
    title: "Good to know",
    text: "Three columns under the product, such as fit, care and styling.",
  },
  "section.crown_added": {
    title: "Added to cart box",
    text: "The words in the small box that opens after a product is added.",
  },
  "section.dewe_hero": {
    title: "Main photo",
    text: "The big photo, headline and button at the top of your home page.",
  },
  "section.dewe_bestsellers": {
    title: "Product row",
    text: "Pick which products show in this row: the newest, one category, or your own choice.",
  },
  "section.dewe_philosophy": {
    title: "Two photo cards",
    text: "A heading with two cards. Change each photo, its words and where the button goes.",
  },
  "section.dewe_routine": {
    title: "Routine",
    text: "A photo with a morning tip and an evening tip.",
  },
  "section.dewe_benefits": {
    title: "Product highlights",
    text: "Three short points under the buy buttons. Keep them true for your products.",
  },
  "section.dewe_product_routine": {
    title: "Product page routine",
    text: "Morning and evening tips at the bottom of product pages.",
  },
  "section.wishlist_words": {
    title: "Wishlist page",
    text: "The heading of the saved items page and what shows when nothing is saved.",
  },
  "section.cart_words": {
    title: "Shopping bag words",
    text: "The words shoppers read in the side bag and at the checkout button.",
  },
  "section.catalog_grid": {
    title: "Catalogue",
    text: "The product grid on your home and collection pages: columns, filters and the words around them.",
  },
  "section.search_overlay": {
    title: "Search window",
    text: "The words in the search window and the popular searches shoppers can tap.",
  },
  "section.product_cards": {
    title: "Product cards",
    text: "Badges, quick add words and colour dots on product pictures.",
  },
  "section.collection_page": {
    title: "Collection page",
    text: "The heading, filters and sorting words on your collection and search pages.",
  },
  "section.journal_page": {
    title: "Journal page",
    text: "The heading of your blog and what shows on each post.",
  },
  "section.story_page": {
    title: "Story pages",
    text: "The small line above the heading on pages such as your story.",
  },
  "section.contact_words": {
    title: "Contact form",
    text: "The labels and messages of the contact form on your pages.",
  },
  "section.shelf_new": productRowHelp,
  "section.shelf_serums": productRowHelp,
  "section.shelf_hair": productRowHelp,
  "section.shelf_body": productRowHelp,
  "section.wordmark_divider": {
    title: "Store name between product rows",
    text: "Leave the text blank to show your store name, or write a short line of your own. Choose colours that keep the words easy to read.",
  },
  "section.collection_promo": {
    title: "Pictures that link to categories",
    text: "Use pictures to help shoppers find categories in your store. Check that each picture opens the category it shows.",
  },
  "section.image_text": {
    title: "Picture with a short message",
    text: "Add a photo and a short message about what it shows. If you add a button, link it to a page that fits the message.",
  },
  "section.campaign_banner": {
    title: "Main banner",
    text: "Add a large picture, a short headline and a button. Use the button to lead shoppers to a category or a current offer.",
  },
  "section.announcement_bar": {
    title: "Announcement bar",
    text: "Share a short store update, such as a delivery notice. Leave it off when you have nothing current to announce.",
  },
  "section.header": {
    title: "Header",
    text: "This is the top of every store page. Add your logo and choose which menu links customers see.",
  },
  "section.marquee_strip": {
    title: "Moving message strip",
    text: "A scrolling black strip for a short update or offer. Sample offers stay hidden on live stores until you write your own.",
  },
  "section.category_tiles": {
    title: "Category tiles",
    text: "Portrait photo tiles linking to your store categories. Pick a real category for each tile or keep the sample look while setting up.",
  },
  "section.quality_banner": {
    title: "Editorial banner",
    text: "Two side portraits framing a centred headline. Swap the photos and wording to match your own brand.",
  },
  "section.studio_social": {
    title: "Studio and social",
    text: "A headline and tilted photo collage linking to your social profile. Sample handles stay hidden on live stores.",
  },
  "section.product_shelf": {
    title: "Product shelf",
    text: "A row of products from your live catalogue. Show a category or hand-pick the styles you want shoppers to see first.",
  },
  "section.hero": {
    title: "Main picture and message",
    text: "This is the large image and message near the top of your home page. Use a clear photo and one main button.",
  },
  "section.brand_statement": {
    title: "What makes your store special",
    text: "Tell shoppers what makes your store special in a few simple words.",
  },
  "section.service_features": {
    title: "What shoppers can expect",
    text: "Tell shoppers how soon you send orders or how they can return them. Only promise what you can deliver.",
  },
  "section.logo_cloud": {
    title: "Brand logos",
    text: "Show logos for brands you actually sell or work with. Hide this part if you have none to add.",
  },
  "section.promo_tiles": {
    title: "Pictures that link to offers or categories",
    text: "Link each picture to a current offer or an existing category. Check that each link opens the right page.",
  },
  "section.featured_products": {
    title: "Featured products",
    text: "Choose products to put in the spotlight. Keep the list focused so shoppers can scan it easily.",
  },
  "section.category_grid": {
    title: "Category circles",
    text: "These round pictures help shoppers browse your categories. Each one should open its matching category page.",
  },
  "section.category_circles": {
    title: "Category circles",
    text: "These round pictures link to your categories. Choose ‘Use my categories’ to show the names and pictures you’ve already added.",
  },
  "section.hero_wordmark": {
    title: "Big store name on the main banner",
    text: "Set the large store name shoppers see near the top of the page. Keep it short and easy to read.",
  },
  "section.brand_strip": {
    title: "Brand logos",
    text: "Show brands you actually sell or work with. Hide this part if you have no logos to add.",
  },
  "section.countdown_banners": {
    title: "Countdown to an offer or event",
    text: "Use a countdown only for a real event with a clear end time. Remove expired events so shoppers are not misled.",
  },
  "section.utility_bar": {
    title: "Quick links",
    text: "Add a few useful links above your main menu, such as delivery information or contact details.",
  },
  "section.catalog_cta": {
    title: "Shop button",
    text: "Point shoppers to a real category or product list. Check the button after saving to make sure it opens correctly.",
  },
  "section.cart_drawer": {
    title: "Shopping bag",
    text: "Choose what shoppers can do in the side shopping bag, including notes, discount codes and useful links.",
  },
  "section.pairings": {
    title: "Matching products",
    text: "Suggest products that genuinely go well together. Choose real products and keep the list useful.",
  },
  "section.product_main": {
    title: "Product details",
    text: "Choose how each product page shows its photos, price, options and buying button.",
  },
  "section.product_card": {
    title: "Product cards",
    text: "Choose what shoppers see when products appear in a list, including photos, prices and available options.",
  },
  "section.product_accordions": {
    title: "Extra product details",
    text: "Add useful details such as ingredients, sizing or delivery information. Keep each answer clear and accurate.",
  },
  "section.sticky_buy_bar": {
    title: "Buy button that follows you as you scroll",
    text: "Keep the buy button visible while shoppers read a product page. Turn it off if it gets in the way on small screens.",
  },
  "section.contact": {
    title: "Contact details",
    text: "Give shoppers a clear way to reach you. Only show contact details that you monitor.",
  },
  "section.breadcrumb": {
    title: "Where you are",
    text: "Show shoppers where they are in your store and let them step back to a broader category.",
  },
  "section.category_nav": {
    title: "Category menu",
    text: "Help shoppers move between your real categories. Remove links to categories you no longer use.",
  },
  "section.newsletter": {
    title: "Email sign-up",
    text: "Invite shoppers to hear from you by email. Turn this off if you are not ready to collect sign-ups.",
  },
  "section.social_gallery": {
    title: "Photos from social media",
    text: "Share recent photos from your social account. Use images you have permission to show.",
  },
  "section.footer": {
    title: "Bottom of the page",
    text: "Add useful links and current contact details at the bottom of your store pages.",
  },
  "section.clients": {
    title: "Client strip",
    text: "Show the names or logos of clients you have really worked with. Turn this part off if you have none to show yet.",
  },
  "section.about_intro": {
    title: "About, on the home page",
    text: "A short introduction to you and your work, with a picture and a button to your About page.",
  },
  "section.selected_work": {
    title: "Selected work",
    text: "Pick the projects to feature on the home page. Each one needs a picture, a title and a short line.",
  },
  "section.services": {
    title: "Services, on the home page",
    text: "List what you offer in a few words. Each service links to your Services page.",
  },
  "section.band": {
    title: "Dark band",
    text: "A bold statement with a picture and a few numbers. Only add numbers that are true, or turn the numbers off.",
  },
  "section.reviews": {
    title: "Reviews",
    text: "Quote kind words from real clients, with their permission. Turn this part off until you have some.",
  },
  "section.profile": {
    title: "Banner and profile",
    text: "The top of your stall: banner, photo, name and a few words about what you sell. Your name, location and open or closed sign are in Settings.",
  },
  "section.pinned_item": {
    title: "Pinned item",
    text: "Puts your best items at the top. Pin them from Items. Plus pins 3 and Pro pins 10.",
  },
  "section.media_embed": {
    title: "Music or video",
    text: "Paste a Spotify, SoundCloud or YouTube link to play it on your stall. It stays hidden until you add a link.",
  },
  "section.catalog": {
    title: "Items",
    text: "All your items, with a tab for each of your categories. A category without items stays hidden.",
  },
  "section.promo_banner": {
    title: "Promo banner",
    text: "A wide photo banner with a heading and a button.",
  },
  "section.ticker_strip": {
    title: "Ticker strip",
    text: "A scrolling message bar across the page. Respects reduced motion.",
  },
  "section.section_photos": {
    title: "Two photos",
    text: "Two square photos side by side, each with a caption.",
  },
  "section.page_background": {
    title: "Home page background",
    text: "A picture behind the home page. Switch it on to use it.",
  },
  "section.item_page": {
    title: "Item page",
    text: "The wording and second photo on each item's own page. Prices, options and postage come from the item.",
  },
  "section.share_stall": {
    title: "Share this stall",
    text: "A QR code and link to your stall. Buyers can scan it, copy it or download it.",
  },
  "section.shop_page": {
    title: "Shop page",
    text: "The wording and layout for your full item catalogue page.",
  },
  "section.cart_page": {
    title: "Bag page",
    text: "The wording shown on your bag page, including when it is empty.",
  },
  "section.wishlist_page": {
    title: "Wishlist page",
    text: "The wording shown on the page where buyers see the items they saved, including when it is empty.",
  },
  "section.latest_posts": {
    title: "Latest posts",
    text: "Your blog posts on your home page. Show the newest automatically, or choose posts and drag them into your own order. It stays hidden until you publish a post.",
  },
  "section.cta": {
    title: "Contact box",
    text: "A closing invitation to get in touch, with one button.",
  },
  "section.about_page": {
    title: "About page",
    text: "Your story: a heading, a picture and a few paragraphs about how you work.",
  },
  "section.skills": {
    title: "Skills",
    text: "The tools and strengths you want people to know about.",
  },
  "section.experience": {
    title: "Experience",
    text: "Where you have worked and what you did. Only list real roles.",
  },
  "section.services_page": {
    title: "Services page",
    text: "Describe each service you offer, what it includes and how it helps.",
  },
  "section.service_detail": {
    title: "Service detail page",
    text: "Shared headings, call box, recent jobs and related advice shown on each service detail view.",
  },
  "section.process": {
    title: "How you work",
    text: "The steps from first message to finished project.",
  },
  "section.faq": {
    title: "Questions and answers",
    text: "Answer the questions clients ask most, in your own words.",
  },
  "section.work_page": {
    title: "Work page",
    text: "The heading and filter labels for your list of projects.",
  },
  "section.blog_page": {
    title: "Blog page",
    text: "Header, featured guide, advice cards and bottom callout on your Blog page.",
  },
  "section.blog_post_page": {
    title: "Blog post page",
    text: "Article layout, pull quote, tip box and callout for an individual guide.",
  },
  "section.project_page": {
    title: "Project page",
    text: "Labels and buttons shown on every project page.",
  },
  "section.contact_page": {
    title: "Contact page",
    text: "Your contact details and the enquiry form. Enquiries are emailed to your store email address.",
  },
  "section.promotional_banner": {
    title: "Offer banner",
    text: "Use this for a current offer only. Make sure the offer is real and the button goes to the right page.",
  },
  "section.testimonials": {
    title: "Customer quotes",
    text: "Show genuine customer feedback only, and make sure you have permission to share it.",
  },
  "section.trust": {
    title: "Trust highlights",
    text: "Short credentials and guarantees. Sample claims stay hidden on live websites until you replace them.",
  },
  "section.featured": {
    title: "Featured work",
    text: "Highlight one finish, craft detail, or approach with a photo and a link.",
  },
  "section.recent_projects": {
    title: "Recent projects",
    text: "A curated row of finished rooms or projects linked from your home page.",
  },
  "section.areas": {
    title: "Areas covered",
    text: "List the towns and neighbourhoods you travel to for quotes and decorating work.",
  },
  "section.why_us": {
    title: "Why choose us",
    text: "Explain how your team works, how you price jobs, and link visitors to your quote form or recent work.",
  },
  "section.projects": {
    title: "Recent projects",
    text: "Showcase recent jobs with photos and links to your Projects page.",
  },
  "section.reviews_quote": {
    title: "Reviews & quick quote",
    text: "Pair genuine customer reviews with a quick-quote form that sends enquiries to Messages. Demo claims stay hidden on live websites.",
  },
  "section.kerbline_hero": {
    title: "Campaign hero",
    text: "Your opening campaign photo, headline and button. Keep the main subject centred and link to a real collection.",
  },
  "section.kerbline_featured": {
    title: "Featured drop",
    text: "Highlight a campaign or capsule collection with an editorial photo, short story and button.",
  },
  "section.kerbline_categories": {
    title: "Shop by category",
    text: "Add up to eight category links to help shoppers jump straight to outerwear, tees, bottoms or accessories.",
  },
  "section.overprint_drops": {
    title: "Drop grid",
    text: "Your opening four-column drop grid. Pick specific products or leave empty to show your newest drops automatically.",
  },
  "section.overprint_collections": {
    title: "Collection tiles",
    text: "Three rounded editorial tiles with corner arrows. Replace each photo, title and link with your own collections.",
  },
  "section.overprint_second_pass": {
    title: "Second Pass row",
    text: "Horizontal sliding product row with square desktop arrows. Pick products or show your latest catalogue.",
  },
  "section.overprint_story": {
    title: "Brand story banner",
    text: "Full-width photo with a two-tone heading, short story and button. Add a phone photo so faces stay clearly framed.",
  },
  "section.overprint_classics": {
    title: "Classics row",
    text: "Curved overlapping product row with a centred outlined heading and View all button.",
  },
  "section.overprint_logos": {
    title: "Logo strip",
    text: "Scrolling strip of partner or stockist marks. Stays hidden on live stores until you add real logos.",
  },
  "section.overprint_promo_popup": {
    title: "Promo popup & tab",
    text: "First-order offer popup and bottom-right corner tab. Stays hidden on live stores until a real active discount code is set.",
  },
  "section.overprint_lookbook": {
    title: "Product lookbook strip",
    text: "Rounded square editorial lookbook gallery shown at the bottom of product pages.",
  },
  "section.overprint_colours": {
    title: "Colours by area",
    text: "Customise colours for the announcement bar, header, buttons, badges, cart drawer, popup and footer.",
  },
  "section.zurea_hero": {
    title: "Hero carousel",
    text: "The big photo slides at the top of your home page. Each has its own photos, words and button. Visitors move between them.",
  },
  "section.zurea_promos": {
    title: "Category promos",
    text: "Three cards that lead to a category. Change each photo, its words and where the button goes.",
  },
  "section.zurea_featured_products": {
    title: "Featured products",
    text: "A product row with three tabs. Name each tab and pick which products it shows.",
  },
  "section.related_products": {
    title: "Related products",
    text: "YOU MAY ALSO LIKE product row shown under each product page. Leave hand-picked products empty to show suggestions automatically.",
  },
  "section.complete_the_look": {
    title: "Complete the look",
    text: "Product row shown below the shopping cart. Stays hidden when the cart is empty.",
  },
  "section.zurea_colours": {
    title: "Theme colours",
    text: "The colours used across your whole store. Each part of a page can also have its own background and text colours.",
  },
  "section.story": {
    title: "Our story",
    text: "Tell visitors who you are and what makes your place worth a visit. Sample figures stay hidden on a live website until you replace them.",
  },
  "section.menu_preview": {
    title: "Menu (categories & dishes)",
    text: "Edit your categories and dishes once here to update both the Home menu preview and the full Menu page.",
  },
  "section.pillars": {
    title: "The little things",
    text: "Highlight six short promises or details visitors can expect when they drop in.",
  },
  "section.gallery": {
    title: "Gallery",
    text: "Show six photos from around your website and add an optional social link.",
  },
  "section.banner": {
    title: "Booking banner",
    text: "A full-width photo banner inviting visitors to book a table or browse the menu.",
  },
  "section.menu_hero": {
    title: "Menu hero",
    text: "Set the heading, short intro and opening hours shown at the top of the Menu page.",
  },
  "section.menu_allergens": {
    title: "Allergen strip",
    text: "Remind visitors about dietary labels and how to ask the team about allergies.",
  },
  "section.menu_banner": {
    title: "Menu banner",
    text: "A closing call to action at the bottom of the Menu page.",
  },
  "section.about_hero": {
    title: "About hero",
    text: "Introduce your website with a headline, short intro and an interior photo.",
  },
  "section.about_story": {
    title: "How it started",
    text: "Share your background story and optional figures. Untouched sample figures stay hidden on a live website.",
  },
  "section.about_team": {
    title: "Team",
    text: "Introduce the people behind the counter with their photo, name and role. Sample members stay hidden on a live website.",
  },
  "section.about_pillars": {
    title: "Done properly",
    text: "List the values or standards your team works by.",
  },
  "section.about_gallery": {
    title: "About gallery",
    text: "An eight-photo grid showing everyday life around your space.",
  },
  "section.about_banner": {
    title: "About banner",
    text: "Invite visitors to book a table after reading your story.",
  },
  "section.visit_hero": {
    title: "Visit hero",
    text: "Welcome visitors with a headline, intro and shopfront photo.",
  },
  "section.visit_booking": {
    title: "Booking request form",
    text: "Visitors can request a table date, time and party size. Requests arrive in Messages so you can confirm by email.",
  },
  "section.visit_map": {
    title: "Map & directions",
    text: "Show an illustrative map and a Google Maps link built from your address.",
  },
  "section.visit_faq": {
    title: "Visit FAQ",
    text: "Answer common questions before visitors arrive.",
  },
  "section.visit_banner": {
    title: "Visit banner",
    text: "Point visitors from the Visit & Book page to your menu.",
  },
  "section.contact_hero": {
    title: "Contact hero",
    text: "Set the opening heading and intro for the Contact page.",
  },
  "section.contact_form": {
    title: "Enquiry form",
    text: "Customise form labels and topics. Messages from visitors go straight to your dashboard.",
  },
  "section.contact_help": {
    title: "How can we help?",
    text: "Cards for events, catering or jobs that jump straight to the form with the matching topic selected.",
  },
  "section.contact_faq": {
    title: "Contact FAQ",
    text: "Quick answers to common questions on the Contact page.",
  },
  "section.hype_row": {
    title: "Shop the Hype row",
    text: "Pick up to four featured pieces to highlight in a square-framed row on your home page.",
  },
  "section.hype_row_2": {
    title: "Second product row",
    text: "Works like Shop the Hype. Give it its own heading and pick up to four items to show below your collections edit.",
  },
  "section.hype_row_3": {
    title: "Third product row",
    text: "Works like Shop the Hype. Give it its own heading and pick up to four items to show below the second product row.",
  },
  "section.collections_edit": {
    title: "Collections edit",
    text: "Show four curated category tiles with photos, titles, and links to browse your stall.",
  },
  "section.irl_looks": {
    title: "In real life looks",
    text: "Display four styled lookbook photos below your collections edit.",
  },
  "section.it_girl_hero": {
    title: "Main collage banner",
    text: "The centre photo, four tilted corner prints, headline and button at the top of your home page. Describe each photo for screen readers.",
  },
  "section.it_girl_categories": {
    title: "Category Polaroids",
    text: "Tilted photo tiles that link shoppers to your main categories. Give each tile a short caption and check where it links.",
  },
  "section.it_girl_new_arrivals": productRowHelp,
  "section.it_girl_feature_banner": {
    title: "Feature banner",
    text: "A wide photo next to a short headline, line of text and button. Use it to spotlight a collection or occasion.",
  },
  "section.it_girl_best_sellers": productRowHelp,
  "section.it_girl_shop_the_look": {
    title: "Shop the look strip",
    text: "A row of tilted photo tiles that link to outfits or pieces. Check that each tile points to the right page.",
  },
  "section.it_girl_story": {
    title: "About your brand",
    text: "A short introduction to your store with a photo and button. Keep it brief so shoppers see what makes you different.",
  },
  "section.onyx_hero": {
    title: "Main banner",
    text: "The large photo, headline and button at the top of your home page. Describe the photo for screen readers.",
  },
  "section.onyx_strip": {
    title: "Moving message strip",
    text: "A short line that runs across the page. Only write claims that are true for your store.",
  },
  "section.onyx_tiles": {
    title: "Category tiles",
    text: "Large tiles that link shoppers to your main categories. Check where each one goes.",
  },
  "section.onyx_triptych": {
    title: "Three photos",
    text: "Three photos side by side. Add a short description to each for screen readers.",
  },
  "section.onyx_products": {
    title: "Product row",
    text: "Choose which products show here. Names, prices and stock come from your products.",
  },
  "section.onyx_social": {
    title: "Social feature",
    text: "A photo and your social links. It stays hidden on your live store until you add your own handle or link.",
  },
  "section.onyx_mailing": {
    title: "Email sign-up",
    text: "The heading and words above the box where shoppers join your mailing list.",
  },
  "section.onyx_product": {
    title: "Product details",
    text: "The words and choices around the buy button on each product page.",
  },
  "section.onyx_details": {
    title: "Product information rows",
    text: "The rows that open under the buy button, such as care and delivery. Write what is true for your products.",
  },
  "section.onyx_sticky": {
    title: "Phone buy bar",
    text: "The bar with price and add button that stays at the bottom of a product page on phones.",
  },
  "section.onyx_finish": {
    title: "Detail banner",
    text: "A wide photo and short line shown below the product details.",
  },
  "section.onyx_pairings": {
    title: "Goes well with",
    text: "A row of other products suggested on each product page.",
  },
  "section.onyx_collection": {
    title: "Shop page",
    text: "The heading and search box above your product list.",
  },
  "section.onyx_card": {
    title: "Product cards",
    text: "How each product looks in lists and rows.",
  },
  "section.onyx_search": {
    title: "Search",
    text: "The words shoppers see in the full screen search.",
  },
  "section.onyx_bag": {
    title: "Bag",
    text: "The words shown when the shopping bag is empty.",
  },
  "section.onyx_wishlist": {
    title: "Wishlist page",
    text: "The heading and words on the page where shoppers see saved products.",
  },
  "section.onyx_journal": {
    title: "Blog page",
    text: "The heading and words above your list of posts.",
  },
  "panel.theme_settings": {
    title: "Theme settings",
    text: "These choices affect the look of your whole store, including its colours and fonts.",
  },
};

export function getThemeEditorHelp(key: string): ThemeEditorHelpContent | undefined {
  return Object.prototype.hasOwnProperty.call(THEME_EDITOR_HELP, key)
    ? THEME_EDITOR_HELP[key as ThemeEditorHelpKey]
    : undefined;
}

export function toOwnerFacingTerm(term: string): string {
  return THEME_EDITOR_GLOSSARY[term as keyof typeof THEME_EDITOR_GLOSSARY] ?? term;
}
