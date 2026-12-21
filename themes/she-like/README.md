# She Like (`she-like`)

- **Look:** UK going-out fashion store from the approved Stage 1 demo. White page, `#F5F5F6` tiles, ink text `#101014`, raspberry accent `#C90055`, Bodoni Moda headings and wordmark, Mrs Saint Delafield script and Inter body (all bundled in `public/themes/she-like/fonts`). Square corners (radius 0), no pill shapes, SVG icons only.
- **Plan:** Pro store theme (`lib/billing/plans.ts`).
- **Code:** `themes/she-like/` (definition, layout, showcase) and `components/themes/shelike-kit/` (header, footer, sections, product card, product page, bag page, Added-to-bag panel, shop page, wishlist page, search sheet, `shelike.css`).
- **CSS scoping:** every rule sits under `[data-pc-theme="she-like"]`. Colours come only from the 11 `--pc-*` tokens (tints are `color-mix()`); no fixed colours in TSX or CSS. The few garment colours of the demo products live in `showcase.ts` (preview only).
- **Pages with their own layout:** product, shop (`collection`), wishlist, bag (`/cart`, a full page, not a drawer), search sheet. FAQ, delivery, about, terms, privacy and contact use the store's own pages.
- **Images:** demo photos and 113 SVG icons in `public/themes/she-like/`, all replaceable. See `ASSET_LIST.md` and `IMAGE_SOURCES.md`.

## Honest defaults vs showcase

A real store that applies the theme shows only what it really has: sample reviews, sample promo code, sample bag lines, sample newsletter result and sale tags appear only in previews or on a real discount. Stars show only on products with reviews. The bag takes card payment only (no wallet or pay-later logos). Delivery choices are radios. `showcase.ts` holds the demo content and is used only by `/theme-preview/she-like?showcase=1`.

## Phone and form rules (from the founder, Dec 2026)

- Phone menu drops down under the header (not a drawer), the button turns into an X, the page behind goes grey.
- Product gallery has arrow buttons; footer titles are Shop / Help / About / Social; button text is weight 500.
- Text fields have no focus outline: the border turns ink with a 1px ink inner shadow. Search bars show focus on the frame only. Chrome's search clear button is hidden.

## Editability Table

| Area | What the merchant edits | Section id |
|---|---|---|
| Tokens | page, surface, text, muted, accent, accent text, border colours; heading and body font; radius; button style | tokens |
| Announcement | text, link label and URL, bar and text colour | `announcement_bar` |
| Header | store name, search hint, read-aloud labels, wishlist word, menu words, wishlist heart on/off (menu items come from the store's menu) | `header` |
| Hero | photos (computer and phone), alt text, monogram, two headline lines, subline, script words, button words and link | `shelike_hero` |
| Product rows 1 to 6 | heading, anchor, source (latest / category / manual), category, product picks, offset, count, view-all words and link | `collection_1` ... `collection_6` |
| Promo banners 1 to 3 | photos, alt text, script words, two headline lines, subline, button words and link | `promo_1`, `promo_2`, `promo_3` |
| Scrolling strip | words, pink item, speed, read-aloud name | `shelike_ticker` |
| Shop by category | heading, tiles (photo, label, link) | `shelike_categories` |
| Newsletter | heading, subheading, button, form action URL, field name, email hint, colours | `newsletter` |
| Product page words | breadcrumb, buttons, headings, size guide, labels, delivery note, accordion headings, reviews, similar and also-like headings and links, sample reviews | `product_page` |
| Size guide and fit notes | title, column names, sizes, fit notes | `size_guide` |
| Bag page and Added-to-bag panel | every word on the bag page, empty state, promo, delivery, totals, panel buttons, sample lines for previews | `cart_words` |
| Search | heading, popular searches, headings, no-results words, button and picture | `search_overlay` |
| Product cards | new tag, save words, colour dots, sign-up preview message | `product_cards` |
| Shop page | breadcrumb, headings, counts, sort words, empty state | `collection_page` |
| Wishlist page | heading, empty words, button, picture | `wishlist_words` |
| Footer | four column titles and links, social column, small print, country line, store name | `footer` |

Colours and background per section use the shared section colour controls (`SectionRenderer`); there are no duplicate colour fields.

## Checks run

`tsc --noEmit`, `theme:contract` (23 sections, 250 fields), `theme:check`, unit tests, and screenshots of every state at 1440 and 390 (phone menu, dropdown, search empty / typed / results / no results, Added-to-bag panel, bag page filled, wishlist, newsletter typed and sent).
