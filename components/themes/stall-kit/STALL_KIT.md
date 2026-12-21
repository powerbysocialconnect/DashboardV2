# Stall Kit (`components/themes/stall-kit`)

Shared rendering, theme contract, and plan-aware customisation system for all PixeoCommerce Stall themes (`replay-rack`, `static-fm`, and upcoming themes such as `mochi-cat`).

## 1. Adding a New Stall Theme

Every Stall theme is defined in **3 files** under `themes/<code>/` plus static sample assets in `public/themes/<code>/`:

1. `themes/<code>/definition.ts` — Export a `StallThemePresetOptions` object and build the `ThemeDefinition` with `createStallThemeDefinition(PRESET)` from `StallThemeDefinition.ts`.
   - `code`: unique kebab-case theme code. Also add it to `STALL_THEME_CODES` in `lib/billing/plans.ts` so lane isolation keeps it Stall-only.
   - `look`: default typography (`headingFont`, `bodyFont`, `headingStyle`, `headingWeight`), `buttonStyle` (`pill` | `rounded` | `square` | `outline` | `soft` | `hard-shadow` | `text`), `cardStyle`, `iconSet` (`stamp` | `signal` | `gel`), `pageBackground` (`solid` | `gradient` | `pattern` | `image`), `pattern`, and `status` colours.
   - `colorPresets`: 3–4 preset palettes for Stall Basic (every colour must come from settings/presets, never hard-coded in CSS).
   - `sample`: complete demo stall content (hero banner, avatar, bio, socials, pinned item, optional embed, categories, grid items, QR fallback) so a fresh stall matches the demo out of the box.
2. `themes/<code>/Layout.tsx` — One-liner:
   ```tsx
   "use client";
   import { createStallThemeLayout } from "@/components/themes/stall-kit/StallLayout";
   import { MY_PRESET } from "./definition";
   export default createStallThemeLayout(MY_PRESET);
   ```
3. `themes/<code>/preview.png` (and `public/themes/<code>/preview.png`) — 1600×1000 PNG within 600 KB.
4. Run `npm run theme:registry && npm run theme:check` to register and validate the theme contract.

## 2. Settings Schema & Plan Gating

- **No hard-coded theme colours, fonts, or backgrounds.** `lib/stalls/look.ts` resolves all tokens into `--stall-*` CSS variables and `data-stall-*` attributes consumed by `stall.css`.
- **Basic (`stall-basic`)**: can pick from the theme's `colorPresets`, toggle light/dark mode, and hide sections. Fonts, button/card styles, icons, spacing, custom backgrounds, and section ordering/renaming are locked in both UI (`components/theme-editor/StallPlanEditor.tsx`, `lib/stalls/editor.ts`) and server saves (`lib/themes/themeConfigService.ts`).
- **Plus (`stall-plus`) & Pro (`stall-pro`)**: full customisation of colours, backgrounds (photo + scrim, gradient, pattern, grain), fonts, spacing, roundness, all 7 button styles, card styles, Stamp/Signal/Gel icons, section order/renaming, and saved look presets.
- **No video banners or item videos** on any plan. Music/video embeds (`StallEmbed.tsx` — Spotify, SoundCloud, YouTube) work on every plan.

## 3. Shared Helpers for Batches 2–4

- **DMCC Act 2024 Pricing (`lib/stalls/pricing.ts`)**: Single source of truth for Buyer Protection (`5%` of item subtotal + `50p` per order, postage excluded).
  - Item card / pinned item / item page headline: `calculateSingleItemTotals(price, postage)` (`item × 1.05 + 0.50` incl. Buyer Protection, with item price + postage shown underneath).
  - Cart / multi-item checkout: `calculateStallOrderTotals(items, postage)`.
- **Plans & Limits (`lib/stalls/plans.ts`, `lib/billing/plans.ts`, `lib/billing/resolveStorePlan.ts`)**:
  - `stall-basic`: 10 items, 4 photos/item, no pins/sale/variants/digital.
  - `stall-plus`: 40 items, 8 photos/item, 3 pins, sale price, size/colour options, custom social icon colours, custom domain.
  - `stall-pro`: 75 items, 12 photos/item, 10 pins, digital downloads, removable "Made with PixeoCommerce" badge.
- **Socials (`lib/stalls/social.ts`)**: `StallSocialConfig` (`shape`, `colourMode`, `allBgColor`, `allFgColor`, `items`), URL & SVG sanitizers (`buildSocialProfileUrl`, `sanitizeSvgMarkup`), backed by `public.stall_social_networks` (18 seeded rows, editable in `/admin/stalls/social-networks`).
- **QR (`lib/stalls/qr.ts`, `StallQRCode.tsx`)**: Real scannable QR matrix encoder for stall URLs (no external QR API).

## 4. Database Schema (Batch 1 Migrations)

Applied to `pixeocommerce-test` (`cxxejzrxeqydygwxpalz`):
- `supabase/migrations/20261219180000_stalls_foundation.sql`:
  - `stores`: `lane` (`'store'|'website'|'stall'`), `seller_type` (`'private'|'trader'`), `business_contact`, `stall_open`, `stall_location`, `stall_bio`, `stall_social_config`.
  - `products`: `item_type` (`'physical'|'digital'`), `one_of_one`, `accept_offers`, `pinned`, `postage_price`, `postage_service`, `size_label`.
  - `products.free_postage` (`20261221170000`): free postage on one item (Plus and Pro).
  - `stall_social_networks`: admin-managed network catalog with public read & admin write RLS.
- `supabase/migrations/20261219190000_stalls_plans.sql`:
  - `plans`: `stall-basic` (10), `stall-plus` (40), `stall-pro` (75).
  - `stores`: `plan_source` (`'signup'|'stripe'|'admin_gift'`), `gifted_until`, `gifted_by`, plus trigger `protect_stores_stall_columns` and updated `get_effective_access_plan` (ignores stalls so a free stall never masks a paid Store plan).

## 5. Public demo stall (`/stalls`, `/stalls/<theme>`)

Visitors can try a sample stall before signing up. The pages render a registered Stall theme's own `sample` content in preview mode (no login, no database, no stall rows). The theme switcher is built from the registry (`listDemoThemes` in `lib/stalls/demoStall.ts`), so a new Stall theme appears automatically. The chip is Free, Plus or Pro from `freeOnPlans` / `minPlan`.

- The demo store carries `stallDemoBase`; the kit then sets `isDemo` in `StallContext`, keeps links on the demo path, and Checkout, Message seller, Make an offer and Share (and Copy link) only show `DEMO_STALL_NOTE`.
- Pages are `noindex`. "Made with PixeoCommerce" is always shown. The sticky bar links to `/register`.
- A new Stall theme needs nothing extra. Run `npm run theme:registry`.
