# Core Theme (`core`)

- **Look:** High-contrast minimalist monochrome (`#FFFFFF` background, `#000000` text/accent, `#9CA3AF` muted, `0px` radius).
- **Target merchants:** Fashion, studio, and minimalist product catalogs.
- **Tokens:** Full 11-key `--pc-*` vocabulary in `themes/core/definition.ts` (v3) with read-time v2 legacy token bridge.
- **Sections:** `announcement_bar` (off by default), `header`, `featured_products` (`grid` / `compact`), `footer`.
- **No hero:** Core has no hero section and no `brandingSpec.hero`, so merchants cannot upload a hero image on this theme.
- **Known limits:** Zero hardcoded colors or copy; `npm run theme:check` reports 0 findings and 0 `pc-allow` exceptions.
