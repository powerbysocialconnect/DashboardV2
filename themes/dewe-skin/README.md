# DEWÉ SKIN

K-beauty skincare online store theme (slug `dewe-skin`). Design by Iris; static reference in `Shared\dewe-skin-matched`.
Pages: home, product, bag, shop (collection), wishlist. Every section carries `data-editor-section` in preview.

## What the owner can edit

| Section in the editor | What can be changed |
|---|---|
| Announcement Bar (can be hidden) | Words before it, on computers and tablets; Announcement Text; Link Text; Link URL; Bar Background; Bar Text Color |
| Header | Store name (empty uses your store name); Search box hint; Search (read aloud); Account (read aloud); Bag (read aloud); Wishlist word; Phone menu button (read aloud); Phone menu close button (read aloud); Default menu: Shop (used until you build a menu); Default menu: All products; Default menu: Bestsellers; Default menu: Routine; Default menu: Collections; Default menu: About; Skip to content link; Show wishlist; Show account icon; Account icon label; Account link (empty opens the buyer account) |
| Hero (can be hidden) | Photo (computer); Photo (phone, optional); Photo description (for screen readers); Small label; Headline (a new line breaks it); Line under the headline; Button words; Button link |
| Bestsellers (can be hidden) | Heading; Line under the heading; Which products; Category; Products, in order; How many products; Link anchor (letters and dashes) |
| Philosophy (can be hidden) | Heading; Card 1 photo; Card 1 photo description; Card 1 heading; Card 1 words; Card 1 button words; Card 1 button link; Card 1 link anchor; Card 2 photo; Card 2 photo description; Card 2 heading; Card 2 words; Card 2 button words; Card 2 button link; Card 2 link anchor |
| Routine (can be hidden) | Photo; Photo description (for screen readers); Heading; First tip heading; First tip words; Second tip heading; Second tip words; Link anchor (letters and dashes) |
| Product page words | Breadcrumb: home; Breadcrumb: shop (no category); Breadcrumb (read aloud); Quantity heading; Less button (read aloud); More button (read aloud); Add button; Sold out word; Unavailable word; Save button; Saved button; Photo button (read aloud); First drop-down heading; First drop-down words (used when the product has none); Second drop-down heading; Second drop-down words (used when the product has none); Third drop-down heading; Third drop-down words (used when the product has none); Other products heading, first words; Heading words only shown on larger screens; Heading, last words |
| Product highlights (can be hidden) | Show on these products only (none picked: all); Point 1 icon; Point 1 heading; Point 1 words; Point 2 icon; Point 2 heading; Point 2 words; Point 3 icon; Point 3 heading; Point 3 words |
| Product page routine (can be hidden) | Heading; First tip heading; First tip words; Second tip heading; Second tip words |
| Bag page and bag panel | Bag heading; One item ({count}); Several items ({count}); Keep shopping link; Empty bag words; Empty bag button; Remove; Less button (read aloud, {product}); More button (read aloud, {product}); Summary heading; Subtotal; Delivery row; Delivery row, before checkout; Free word; Delivery choices heading; Discount row; Code box hint; Apply button; Order note; Total; While the total is worked out; Before a delivery option is chosen; Checkout button; Small note with a lock; Delivery and returns link; Delivery and returns page (empty hides it); Other products heading; Message after adding ({product}, bag page stores); Message after removing ({product}); Message when the code box is empty; Preview message for a promo code; Preview message for checkout |
| Search | No results words |
| Product cards | Add button; Button when there are options; Sold out; Save heart (read aloud); Saved heart (read aloud); Remove from the wishlist page; Row of products (read aloud); Newsletter: message after sign-up in previews |
| Shop page | Breadcrumb: home; Breadcrumb (read aloud); Heading of the whole catalogue; One product ({count}); Several products ({count}); Sort control; Sort: your own order; Sort: newest; Sort: cheapest first; Sort: dearest first; Nothing to show |
| Wishlist page | Heading; Nothing saved yet; Button on the empty page |
| Footer (can be hidden) | Newsletter heading; Newsletter line; Email box hint; Email box (read aloud); Sign-up button; Consent line under the box (optional); Send sign-ups to another service (optional web address); Email field name for that service; Message for a wrong email address; Show the newsletter sign-up; Preview message for a link with no page yet ({page} is the link); Column 1 title; Column 1 links; Column 2 title; Column 2 links; Column 3 title; Column 3 links; Show the social icons (links come from Dashboard > Settings); Small print (empty uses the year and store name); Privacy link words; Privacy page (empty hides it); Terms link words; Terms page (empty hides it) |

Products, categories, menus and pages are ordinary store items. Colours and fonts are in Theme settings.

## Known differences from the mockups

- Computer header has a wishlist heart (required by the theme standard); on phones it is in the menu.
- "Save to wishlist" instead of "Save". Product cards have no heart.
- Adding to the bag opens the platform bag panel, not the demo's message.
- Footer links with no page yet are hidden on a live store.

## Not decided

Free or paid is not recorded. `lib/billing/plans.ts` currently lists it at the Premium Store tier as a placeholder.
