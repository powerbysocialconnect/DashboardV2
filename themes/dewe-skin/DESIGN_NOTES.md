# DEWÉ SKIN homepage v3

## Review exports

The 1440 and 390 PNGs labelled closed are the main homepage mockups. The open PNGs show the optional Shop navigation. All four states have matching SVGs with editable type, embedded photography and packaged fonts. The comparison places the original visual reference next to the closed states and shows both expanded headers separately.

## Assets and type

Section folders in public/themes/dewe-skin/ contain the photography, editable artwork and navigation icons. Belleza is used for the wordmark, hero, section titles and editorial headings with no more than 1.15 px tracking. Inter is used for body text and controls. Font binaries and OFL texts are under public/themes/dewe-skin/fonts/.

| Role | Colour |
|---|---|
| Page and cards | #FFFFFF |
| Product photo backgrounds | #F9EEEA |
| Blush backgrounds | #F8F0EC / #F4E9E3 |
| Rose-beige accent | #EADAD1 / #DEC8BE |
| Champagne accent | #C8A896 |
| Ink | #1E1B19 |
| Secondary text on blush | #5E5550 |
| Hairline borders | #D8CEC8 / #E7DFDA |
| Visible hero button outline | #AD8071 |

## Navigation and copy

Desktop Shop disclosure sits below the parent link. The white panel is 221 px wide with a 1 px border, 6 px corner radius, about 10 px inset above and below the links and a blush hover state. Mobile keeps a shared 20 px edge and 44 px rows. Its Shop links indent 12 px. Search, Account and Bag remain available with the menu open or closed. The menu control swaps hamburger for close in its expanded state. The open desktop and mobile review images show the first Shop item hovered or focused.

The routine cards take the place of customer testimonials. The homepage uses general campaign and newsletter copy instead of sample offers, ratings or factual claims. The product titles and prices came from the design brief.

V3 is a review candidate. After review, carry the approved header and footer spacing into the product and cart comps, and preserve the pack shapes across placements.

## V3 adjustments

The mobile wordmark is 21 px and centred. The Search icon begins 24 px beyond the visible end of the logo. The bag badge sits at the icon’s upper-right corner, within the 1308 px desktop and 370 px mobile content edges. Mobile footer columns begin at x = 20, 115 and 260 px. Product-card buttons align at the row baseline, while prices follow the actual title height.

The two hero photos use a softer blush. The desktop trio is taller, with the cream, serum and essence group kept clear of the text and model’s hand. The shelf image ends on the stone. The four new product photos use identical #F9EEEA backdrops and use the first homepage packs as their packaging reference.

## Sage review, 29 December: NOT APPROVED (theme paused)

Open at 6a3d2055. Paths are under components/themes/dewe-skin-kit/. dewe.css is generated, so fix its source.

1. Long owner text overflows fixed heights and nowrap rules.
2. No wishlist heart or count in the phone header.
3. No save heart on product cards; saveLabel, removeLabel and accountAria are editor fields nothing reads.
4. CartPage.tsx picks the cheapest delivery by itself; the shopper must choose.
5. Section colours misfire on the routine block (gradient uses --blush from the theme root).
6. ProductView.tsx:118-125 hides drop-down text equal to the theme default on live stores, so the ready-to-keep words never show. Drop that check and its three useKitDefault lines. Found by reading the code, not tested on a live-mode store.

## Checked before sending to Sage (29 December)

- Items 1 to 6 above are fixed (commits ee80fc4a and later).
- No category or promo cards with a category picker. Bestsellers only uses a category as its product source.
- Bag drawer at 1440 and 390 on a live test store: shared inline delivery picker, styled, nothing preselected, checkout disabled until one is chosen.
- Sizes and sold out on a live test store at 1440 and 390: pass.
- tests/themes/contract.spec.ts is written for the older section ids and fixture products and does not list this theme. Run by hand with it added: overflow, announcement bar, add to bag pass; section-id and fixture-product cases do not apply (preview shows the theme's own demo products).

## Sage round two and Diuse checks (29 December)

- Announcement gap is .35em. Links to a switched-off or renamed block are hidden. Delivery radios show a keyboard focus ring.
- Editor on a test store: text, colour, footer link and photo published and seen live: pass.
- Bag panel to the Stripe test page with a chosen delivery option, total 32 = 20 + 12, at 1440 and 390: pass.
- Unit tests, theme:check, type check, production build: pass.
