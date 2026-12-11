# Beauty Klub (`beauty-klub`)

- **Look:** pink skincare store from the approved Stage 1 demo (demos.pixeocommerce.com/beautyKlub): white page, `#F5F5F5` tiles, `#F27BA8` accent, Bricolage Grotesque headings (bundled in `public/themes/beauty-klub/bricolage.ttf`, OFL) + Arial body, 13px radius.
- **Sections (demo order):** announcement bar (product page by default), header (G1-G4: utility bar, logo row, category nav), hero wordmark (H1), category circles (H2), brand strip (H3), 4 product shelves (H4/H5/H7/H9), countdown banners (H6), wordmark divider (H8), catalog button (H10), product card (shared snippet), breadcrumb (P1), product main (P2), accordions (P3), sticky mobile buy bar (P4), pairings (P5), bag drawer (C1-C5), footer (F1-F4).
- **One product card:** `ProductCard.tsx`, used by every shelf, pairings and the bag; style per shelf: `dots` / `pills` / `plain`.
- **Own product page and bag:** `ProductPage.tsx` (gallery, variants, modifiers, add to cart) and `CartDrawer.tsx` (promo progress, lines, pairing, subtotal), passed to `ThemeFrame` (`cartDrawer` prop).
- **Colours:** only `--pc-*` tokens or colour settings; tints are `color-mix()` of tokens. No fixed colours in TSX or CSS.
- **Images:** demo photos in `public/themes/beauty-klub/`, used as replaceable defaults.

## Editability Table

| Area | What the merchant edits | Section id |
|---|---|---|
| Tokens | page, surface, text, muted, accent, accent text, border colours; heading + body font; radius; button style | tokens |
| Announcement | text, link label + URL, bar + text colour, show on (all / home / product) | `announcement_bar` |
| Header | logo (home / inner / store logo), monogram letters, wordmark + tagline, highlight colour, sticky, icon or text actions, search / bag / account / share / wishlist toggles, account URL, every icon label | `header` |
| Utility bar | link list, right label + URL | `utility_bar` |
| Category nav | menu items, highlight last item, aria label | `category_nav` |
| Hero wordmark | text, colour, image + alt, tilt, vertical offset | `hero_wordmark` |
| Category circles | items (label, image, link), aria label | `category_circles` |
| Brand strip | items (text, logo, style, link), border colour, anchor, aria label | `brand_strip` |
| Shelves (x4) + pairings | title, anchor, view-all URL + label, source (latest / category / manual), category, product ids, offset, count, card style, large heading | `shelf_new`, `shelf_serums`, `shelf_hair`, `shelf_body`, `pairings` |
| Countdown banners | items (image, alt, link, end date or days + time), days label, caption, anchor, aria label | `countdown_banners` |
| Wordmark divider | text, text colour, background | `wordmark_divider` |
| Catalog button | label, URL, style | `catalog_cta` |
| Product card | swatch colours, size pills, show kind, hide .00, save label, swatches label | `product_card` |
| Breadcrumb | home label, middle items, show category, aria label | `breadcrumb` |
| Product main | gallery layout, brand line, size chip, formula labels, stock labels, swatches, add / adding / unavailable labels, wishlist, availability link, description fallback, size line, gallery labels | `product_main` |
| Accordions | items (title, body, source, open, enabled) | `product_accordions` |
| Sticky buy bar | show on mobile, button + text colour | `sticky_buy_bar` |
| Bag drawer | title, labels, empty text, promo (on, threshold, reward, template, done text, note, track colour), pairings (on, title, ids, offset, add label), subtotal, note, checkout / preview / view-bag labels | `cart_drawer` |
| Footer | brand name + description, style, colours, 3 menus (title + links), newsletter (heading, placeholder, button, consent, success, invalid), app card, legal links, city picker, social links, copyright, wordmark (text, colour) | `footer` |

The full key-by-key list lives in the Stage 2 handoff notes (`SETTINGS.md`).

## Checks

`npm run theme:registry`, `npm run theme:check` (includes the contract), `npx tsc --noEmit`, `/theme-preview/beauty-klub?showcase=1` (`&page=product`, `&tokens=`, `&sections=`).
