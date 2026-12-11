# Beauty Klub (`beauty-klub`)

- **Look:** pink skincare store from the approved Stage 1 demo (demos.pixeocommerce.com/beautyKlub): white page, `#F5F5F5` tiles, `#F27BA8` accent, Bricolage Grotesque headings (bundled in `public/themes/beauty-klub/bricolage.ttf`, OFL) + Arial body, 13px radius.
- **Sections (demo order):** announcement bar, header (G1-G5: utility bar, logo row, category nav, search panel), hero wordmark (H1), category circles (H2), brand strip (H3), 4 product shelves (H4/H5/H7/H9), countdown banners (H6), wordmark divider (H8), catalog button (H10), product card (shared snippet), breadcrumb (P1), product main (P2), accordions (P3), sticky mobile buy bar (P4), pairings (P5), bag drawer (C1-C5), footer (F1-F4).
- **One product card:** `ProductCard.tsx`, used by every shelf, pairings and the bag; style per shelf: `dots` / `sizes` / `plain`. Size pills use the product's own option values first.
- **Own product page and bag:** `ProductPage.tsx` (gallery, variants with "(Sold out)" options, low-stock note, add to cart) and `CartDrawer.tsx` (real free-delivery progress when switched on, lines, pairing, order note, discount code, subtotal), passed to `ThemeFrame` (`cartDrawer` prop).
- **Search (G5):** `SearchPanel.tsx` drops a white panel under the header (desktop and phone icon). It searches the store's own products, the same list the shelves use, by name, brand, collection and tags; Esc, the X button or the backdrop close it and focus goes back to the icon. Beauty Klub draws its own panel instead of the platform overlay. All labels are header settings.
- **Colours:** only `--pc-*` tokens or colour settings; tints are `color-mix()` of tokens. No fixed colours in TSX.
- **CSS scoping:** every rule in `theme.css` uses a `.bk-*` class (or the `.bk-root` / `.bk-site-header` / `.bk-footer` / `.bk-cart` wrappers); only the token and button-style variables sit on `[data-pc-theme="beauty-klub"]`. Nothing styles bare platform elements.
- **Images:** demo photos in `public/themes/beauty-klub/`, used as replaceable defaults.

## Honest defaults vs showcase

A real store that switches to Beauty Klub shows only what it really has:

- No sale countdown: a banner timer shows only with a real end date in the future.
- No offers: the announcement, bag promo, delivery note and brand strip start empty or off.
- No invented product facts: size chip, formula labels, size line and description fallback are empty; accordions read the product description.
- No fake newsletter: the footer newsletter is off; when on, it posts to the URL you set, or says "Preview only" when none is set.
- Store name and logo: the wordmark, monogram, copyright and screen-reader labels fall back to the store's own name; the uploaded logo is used when there is one. Long names shrink to fit.
- Footer social links come from the store's own social links first.
- The utility bar is off (the category menu already covers its links).

`showcase.ts` holds the demo content (Beauty Klub name, offers, sample countdown dates that are always in the future, demo menus) and is used only by `/theme-preview/beauty-klub?showcase=1`, never by a real store.

## Editability Table

| Area | What the merchant edits | Section id |
|---|---|---|
| Tokens | page, surface, text, muted, accent, accent text, border colours; heading + body font; radius; button style (soft / pill / square) | tokens |
| Announcement | text, link label + URL, bar + text colour, show on (all / home / product) | `announcement_bar` |
| Header | logo (home / inner / store logo), monogram letters, wordmark + tagline, highlight colour, sticky, icon or text actions, search / bag / account / share / wishlist toggles, account URL, every icon label | `header` |
| Search panel | show search, placeholder, input label, close label, results count (many / one), no-results text + hint, most results to show | `header` |
| Utility bar (off by default) | link list, right label + URL | `utility_bar` |
| Category nav | menu items, highlight last item, aria label | `category_nav` |
| Hero wordmark | text (empty = store name), colour, image + alt, tilt, vertical offset | `hero_wordmark` |
| Category circles | items (label, image, link), aria label | `category_circles` |
| Brand strip (off by default) | items (text, logo, style, link), border colour, anchor, aria label | `brand_strip` |
| Shelves (x4) + pairings | title, anchor, view-all URL + label, source (latest / category / manual), category, product ids, offset, count, card style, large heading | `shelf_new`, `shelf_serums`, `shelf_hair`, `shelf_body`, `pairings` |
| Countdown banners | items (image, alt, link, end date), days label, caption, anchor, aria label | `countdown_banners` |
| Wordmark divider | text (empty = store name), text colour, background | `wordmark_divider` |
| Catalog button | label, URL, style | `catalog_cta` |
| Product card | swatch colours, fallback size pills, show kind, hide .00, save label, swatches label | `product_card` |
| Breadcrumb | home label, middle items, show category, aria label | `breadcrumb` |
| Product main | gallery layout, brand line, size chip, formula labels, stock labels, low-stock note (on, threshold, text), swatches, add / adding / unavailable labels, wishlist, availability link, size line, gallery labels | `product_main` |
| Accordions | items (title, body, source, open, enabled) | `product_accordions` |
| Sticky buy bar | show on mobile, button + text colour | `sticky_buy_bar` |
| Bag drawer | title, labels, empty text, promo (on, threshold, reward, template, done text, note, track colour), order note label, discount code toggle, pairings (on, title, ids, offset, add label), subtotal, note, checkout / preview / view-bag labels | `cart_drawer` |
| Footer | brand name + description, style, colours, 3 menus (title + links), newsletter (on, action URL, field name, heading, placeholder, button, consent, preview text), app card, legal links, city picker, extra social links, copyright, wordmark (text, colour) | `footer` |

The full key-by-key list lives in the Stage 2 handoff notes (`STAGE2_SETTINGS.md`).

## Shared files this theme changed (flagged for review)

- `lib/themes/merchantBrandingSchema.ts`: merchant save now checks theme-defined repeater item fields (number range, select options, hex colours) against the full theme definition, so saving valid theme items no longer fails.
- `tests/theme-merchant-save-roundtrip.test.ts` (new): every registry theme's defaults survive a merchant save.
- `tests/themes/contract.spec.ts`: `beauty-klub` added, with documented exceptions (button token, announcement under the menu, shelf ids for the product-grid checks).

## Checks

`npm run theme:registry`, `npm run theme:check` (includes the contract), `npx tsc --noEmit`, the round-trip unit test, `PREVIEW_BASE_URL=… npx playwright test tests/themes`, `/theme-preview/beauty-klub?showcase=1` (`&page=product`, `&tokens=`, `&sections=`) and `?store=<subdomain>` for a read-only real store.
