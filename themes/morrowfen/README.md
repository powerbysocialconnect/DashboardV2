# Morrow Fen (`morrowfen`)

- **Tier:** Pro (`minPlan: "Pro Store"`), `supportsReviews: true` (store setting `reviewsEnabled` stays off by default).
- **Look:** warm cream `#F6F2E9` page, terracotta `#A05442` framed hero with an inset image, sage `#C0CAB6` panels, umber `#2E2820` square buttons, `Source Serif 4` headings + `Inter` body, radius `0`. Uses the shared `editorial` typography preset.
- **Homepage sections (in order):** `announcement_bar`, `header`, `hero` (`framed-split` + `insetImage`), `service_features` (strip, off), `category_grid` (`captions`), `featured_products` (left-aligned cards + quick add), `promotional_banner` (`contained`), `testimonials` (renders once quotes are added), `newsletter` (`split` with editorial note), `footer` (`columns`, editable link columns).
- **Product page / cart:** shared `ProductDetailView` + `CartDrawer` configured in `definition.ts` (`thumbs-below`, colour swatches + size `select`, quantity, tabs in a sage panel with inline bullets, free-delivery bar, "Complete the edit" upsell). Review slot renders nothing until reviews are enabled.
- **Images:** default hero / inset / banner photos live in `public/themes/morrowfen/` and can be replaced in the editor. Category and product photos come from the store.
- **Checks:** `npm run theme:check` must report 0 findings.
