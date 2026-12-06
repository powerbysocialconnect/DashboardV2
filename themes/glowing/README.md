# Glowing Theme (`glowing`)

- **Look:** Warm editorial storefront (`#F5F1EB` background, `#EDE8E0` surface, `#111111` text, `#C8B28A` accent, `Cormorant Garamond` + `Inter`, `16px` radius, `pill` buttons).
- **Target merchants:** Beauty, skincare, wellness, and boutique lifestyle brands (`minPlan: "Pro Store"`, `supportsReviews: true`).
- **Tokens:** Full 11-key `--pc-*` vocabulary in `themes/glowing/definition.ts` (v4).
- **Sections:** `announcement_bar`, `header`, `hero` (`split` / `centered` / `minimal`), `brand_statement`, `service_features`, `logo_cloud`, `collection_promo`, `featured_products`, `newsletter`, `social_grid`, `footer` (with `showSocialLinks`).
- **Product page / cart:** thumbs-left gallery, accordion info blocks, quantity, Buy it now, trust row; cart drawer titled "Your bag" with free-delivery bar, order note and "Complete the ritual" upsell (all via `productPage` / `cartDrawer` in the definition).
- **Reviews:** gated by `supportsReviews` + the store `reviewsEnabled` setting (default OFF); renders nothing without real reviews.
- **Fonts:** `GlowingStyles.tsx` loads the selected heading/body fonts from Google Fonts and applies the serif sentence-case heading style.
- **Known limits:** All defaults are currency-neutral; `npm run theme:check` reports 0 findings.

## Theme contract

`npm run theme:contract` (part of `theme:check`) walks every registered theme and fails when:

- a declared section type has no renderer in `components/themes/sections/SectionRenderer.tsx`;
- a declared section field key is not read by that section's renderer (repeater item keys included);
- `brandingSpec.hero` exists without a hero section, or a hero section exists without `brandingSpec.hero`.

Header fields are skipped because the header is rendered globally. Footer and announcement-bar fields are checked against the theme's own `Footer.tsx` and the shared frame.


## Editability table (Section 4.2)

| Block | Editable settings (defaults from the Aurelle demo) |
|---|---|
| Announcement bar | on/off, text, link label + URL, background + text colour |
| Header | logo text/image, sticky, icon vs text actions |
| Hero (split) | layout, desktop + mobile image (mobile 1080x1350), eyebrow, heading, subheading, button label + link, image side, split ratio, panel colour |
| Brand statement | heading, body, on/off |
| Service features | style (columns/icons/strip), items (title, subtitle, icon), on/off |
| Featured products ("The Edit") | heading, source, category, manual products, sort, link label + URL, limit, columns, layout, on/off |
| Promo tiles | layout, tiles (image, small label, title, link), on/off |
| Press logos | OFF by default: heading, logos |
| Social gallery | OFF by default: layout, heading, handle, 6 images |
| Newsletter | layout, heading, subheading, placeholder, button label, colours, on/off |
| Footer | brand name/description, copyright, style, link columns, social links |
| Product page + cart drawer | `productPage` / `cartDrawer` config (labels, layout, free-delivery threshold, upsell) |
| Tokens | 11 `--pc-*` tokens (colours, fonts, radius, button style) |

Assets: `public/themes/glowing/*.jpg` (replaceable from the dashboard).
