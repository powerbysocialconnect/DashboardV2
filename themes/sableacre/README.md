# Sable Acre (`sableacre`)

- **Tier:** Premium (`minPlan: "Premium Store"`), `supportsReviews: true` (store setting `reviewsEnabled` stays off by default; nothing renders when off).
- **Look:** ivory `#F9F7EE` page, sand `#D0C4AA` strip and newsletter, espresso `#332A22` pill buttons, `Libre Bodoni` headings + `Inter` body, radius `0` on images. Uses the shared `editorial` typography preset.
- **Homepage sections (in order):** `announcement_bar` (scrolling marquee, two messages), `header`, `hero` (`flanked`: image, centred text, second image), `service_features` (strip), `category_grid` (`circles`), `promotional_banner` (contained, image left, used for the editorial "ritual" block), `featured_products` (carousel with arrows, left-aligned cards + pill quick add), `testimonials` (quotes), `social_grid` (6 images), `newsletter` (`split`), `footer` (`columns`).
- **Product page / cart:** shared `ProductDetailView` + `CartDrawer` (`thumbs-right`, size `select`, quantity, **Buy it now** filled + **Add to bag** outlined side by side, accordion for Details / How to use / Ingredients, review slot in `strip` style, free-delivery bar).
- **Demo text:** "Sample customer", "Sample handle for the demo" and the marquee messages are defaults the merchant replaces in the editor.
- **Checks:** `npm run theme:check` must report 0 findings.
