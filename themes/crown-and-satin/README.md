# Crown & Satin

Hair and wigs online store theme (slug `crown-and-satin`). White, black and soft grey, Jost, square corners.
Pages: home, product, cart, shop (collection), wishlist, about, contact, blog, post. Every section carries `data-editor-section` in preview.

## What the owner can edit

| Section in the editor | What can be changed |
|---|---|
| Announcement bar (can be hidden) | Messages; Change messages by itself; Seconds each message shows; Show the arrows |
| Header | Logo image (empty uses the store name); Store name (empty uses your store name); Show wishlist; Show account icon; Account icon label; Account link (empty opens the buyer account); Default menu: Home (used until you build a menu); Default menu: Shop; Default menu: Shop all; Default menu: FAQs; Default menu: About; Default menu: Blog (blog plans only); Default menu: Contact; Phone menu button (read aloud); Close button (read aloud); Search (read aloud); Account (read aloud); Log in link in the phone menu; Bag (read aloud); Wishlist word |
| Hero (can be hidden) | Photo (computer); Photo (phone, optional); Photo description (for screen readers); Headline; Button words; Button link; Where the words sit |
| Moving strip 1 (can be hidden) | Words; Icon between the words; Seconds for one full pass (higher is slower) |
| Category tiles (can be hidden) | Tiles |
| Best sellers (can be hidden) | Heading; Line under the heading (optional); Which products; Category; Products, in order; How many products; Show the second photo when the mouse is over a product |
| Photo with text (can be hidden) | Photo; Photo description; Heading; Words; Button words; Button link; Photo side (computer) |
| Three icon columns (can be hidden) | Columns |
| Look collage (can be hidden) | First photo; First photo description; Second photo; Second photo description; Third photo; Third photo description; Card heading; Card words; Button words; Button link; Where the card sits (computer) |
| Moving strip 2 (can be hidden) | Words; Icon between the words; Seconds for one full pass (higher is slower) |
| Brand statement (can be hidden) | Heading; Words |
| Featured product (can be hidden) | Product (empty shows your newest); Quantity word; Add button words; Link to the product page |
| Wide banner (can be hidden) | Photo (computer); Photo (phone, optional); Photo description; Heading; Line under the heading; Button words; Button link; Photo darkness (0 to 70) |
| Latest posts (can be hidden) | Heading; How many posts; Sample posts (shown in the preview only, until you publish posts) |
| Moving strip 3 (can be hidden) | Words; Icon between the words; Seconds for one full pass (higher is slower) |
| Newsletter (can be hidden) | Heading; Line under the heading; Email box hint; Sign-up button (read aloud); Message after signing up; Message for a wrong email address; Consent line under the box (optional) |
| Instagram row (can be hidden) | Heading; Photos |
| Product page words | Breadcrumb: home; Breadcrumb: shop; Breadcrumb (read aloud); Quantity word; How many are already in the cart ({count}); Less button (read aloud); More button (read aloud); Add button; Buy now button; Sold out word; Unavailable word; Save button; Saved button; Enlarge photo button (read aloud); Close enlarged photo (read aloud); Photo button (read aloud); Other products heading |
| Product highlights (can be hidden) | Points |
| Good to know (can be hidden) | Heading; Columns |
| Added to cart box | Heading; View cart button ({count}); Check out button; Keep shopping link; Close (read aloud) |
| Cart page and cart drawer | Heading; Keep shopping link; Column: product; Column: quantity; Column: total; Empty cart heading; Empty drawer line; Empty cart button; Remove; Less button (read aloud, {product}); More button (read aloud, {product}); Subtotal; Delivery row; Delivery row, before checkout; Free word; Delivery choices heading; Discount; Code box hint; Apply button; Order note; Total; Total before delivery; While the total is worked out; Before a delivery option is chosen; Line under the total; Check out button; While going to payment; Preview message for a discount code; Preview message for checkout |
| Search | Search box hint; No results words; Close search (read aloud) |
| Product cards | Save heart (read aloud); Saved heart (read aloud); Sold out; Swipe row: back (read aloud); Swipe row: on (read aloud) |
| Shop page | Breadcrumb: home; Breadcrumb (read aloud); Heading of the whole catalogue; One product ({count}); Several products ({count}); Sort control; Sort: your own order; Sort: newest; Sort: cheapest first; Sort: dearest first; Nothing to show; Button when there is nothing to show |
| Wishlist page | Heading; Nothing saved yet; Button on the empty page; Remove link; Add button; Button when there are options; Sold out word |
| Footer (can be hidden) | Column 1 title; Column 1 links; Column 2 title; Column 2 links; Words under the logo; Show the social icons (links come from Dashboard > Settings); Small print (empty uses the year and store name); Privacy link words; Privacy page (empty hides it) |

Products, categories, menus and pages are ordinary store items. Colours, fonts and button corners are in Theme settings.

## Known differences from the static demo

- "Save to wishlist" on the product page (required by the theme standard).
- The cart page also shows Subtotal, Delivery and a discount code box, and has no "Taxes included." line (a theme can't promise that for a store).
- Cart drawer is the platform's shared drawer, styled for this theme.
- No zoom button on the featured product photo.
- Buy it now adds the product, then opens checkout when checkout is active, otherwise the drawer.
- The line under Best sellers is empty by default.
- Footer links to pages that are not published are hidden on a live store. Terms and Cookie Policy have no starter draft.

## Price level

Growth Store and above (founder, 1 January 2027). The level is the `"crown-and-satin"` line in `lib/billing/plans.ts`.
