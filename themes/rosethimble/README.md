# Rosethimble Theme (`rosethimble`)

- **Look:** Soft rose editorial storefront (`#FDF6F3` background, `#EFCFC6` surface, `#4A2624` text, `#5A2E2C` accent, `Gelasio` italic headings + `Inter`, `0px` radius, `pill` buttons).
- **Target merchants:** Skincare, beauty and wellness brands (`minPlan: "Premium Store"`, `supportsReviews: false`).
- **Tokens:** Full 11-key `--pc-*` vocabulary in `themes/rosethimble/definition.ts`.
- **Sections:** `announcement_bar`, `header` (text actions), `hero` (`blob` / `split` / `centered` / `minimal`), `service_features` (strip), `collection_promo` ("Shop by step", caption-below), `featured_products` (landscape cards), `image_text` (banner), `logo_cloud` + `social_grid` (OFF by default), `newsletter` (split), `footer` (link columns).
- **Product page / cart:** grid gallery, tabs in a panel, quantity, Add to bag, trust row; cart drawer "Your bag" with free-delivery bar, order note and "Complete the edit" upsell (`productPage` / `cartDrawer` in the definition).
- **Fonts:** `RosethimbleStyles.tsx` loads the selected heading/body fonts and applies the italic serif, sentence-case style.
- **Known limits:** Card "Quick add" button and the sale badge from the demo are not implemented (needs variant selection logic in the shared product card).

## Editability table (Section 4.2)

| Block | Editable settings (defaults from the Rosethimble demo) |
|---|---|
| Announcement bar | on/off, text, link label + URL, colours |
| Header | logo text/image, sticky, text vs icon actions |
| Hero (blob) | layout, desktop + mobile image (mobile 1080x1350), eyebrow, heading, subheading, button label + link, panel colour |
| Service strip | style, items, strip background + text colour, separator, on/off |
| Promo tiles ("Shop by step") | layout, section heading, tiles (image, title, link), on/off |
| Featured products | heading, source, category, manual products, sort, link label + URL, limit, columns, layout, on/off |
| Image with text | layout, image + alt, image side, heading, text, button label + link, on/off |
| Press logos / Social gallery | OFF by default |
| Newsletter | layout, heading, subheading, placeholder, button label, colours, on/off |
| Footer | brand name/description, copyright, style, link columns, social links |
| Product page + cart drawer | `productPage` / `cartDrawer` config |
| Tokens | 11 `--pc-*` tokens |

Assets: `public/themes/rosethimble/*.jpg` (replaceable from the dashboard).
