# Stalls Button & Social Style Tier Gating Spec (for Kai)

Status: **Spec only** (no gating logic changed in this branch).  
Wording rule: Stall lane always says **stall** and **item** (never "store" or "shop").

---

## 1. Where Button Style & Social Icon Style Are Chosen Today

| Control | File | Lines / Notes | Current Gate |
| --- | --- | --- | --- |
| **Button style** (`buttonStyle` token: `pill`, `rounded`, `square`, `outline`, `soft`, `hard-shadow`, `text`) | `components/themes/stall-kit/StallThemeDefinition.ts` | Lines 152–160 (`select("buttonStyle", ...)`) | Locked on Basic (`allowFullCustomisation === false` in `lib/stalls/editor.ts` / `lib/stalls/look.ts`); all 7 styles open on **Plus** and **Pro**. |
| **Button style dropdown UI** | `components/theme-editor/ThemeFieldEditor.tsx` | Line 577 (`field.key === "buttonStyle"`) | Plain `<Select>`; no tier badges or locked-option preview states. |
| **Per-button colours** (`buttonFill`, `buttonText`, `button2Fill`, `button2Text`) | `components/theme-editor/ButtonColourControl.tsx` + `lib/stalls/look.ts` | `isPaidStallField` strips `isButtonColourField` on Basic; `applyStallPlanToConfig` strips non-palette colour tokens on Basic. | **Plus / Pro** only; locked behind `StallLockedControls` on Basic. |
| **Button CSS styles** (`.pc-stall-root[data-stall-btn="..."]`) | `components/themes/stall-kit/stall.css` | Lines 400–458 (`rounded`, `square`, `outline`, `soft`, `hard-shadow`, `text`; `pill` default). | Applies whatever `look.buttonStyle` resolves to. |
| **Mochi Cat custom button styling** | `themes/mochi-cat/mochi-cat.css` | Theme-scoped styles for Add to cart, Buy, Make offer, Message seller. | Currently follows the theme itself; needs a Pro-only `buttonPack` token if offered cross-theme. |
| **Social icon shape** (`shape`: `circle`, `square`, `plain`, `outline`) | `components/stalls/StallSocialIconsEditor.tsx` | Lines 14–19 (`SHAPES`) and lines 211–233 (buttons calling `update({ shape })`). | **Open on all plans today** (no plan gate on shape!). |
| **Social icon colours** (`colourMode`: `all`/`per`, `allBgColor`, `allFgColor`, per-item `bgColor`/`fgColor`) | `components/stalls/StallSocialIconsEditor.tsx` | Line 74 (`canColour = limits.allowSocialIconColours`, lines 235–297). | Already gated: **Plus / Pro** only. Basic shows locked theme colours + `UpgradeLink plan="Plus"`. |
| **Social icon shape (example-only field in theme editor)** | `components/themes/stall-kit/StallThemeDefinition.ts` + `lib/stalls/editor.ts` | `EXAMPLE_ONLY_FIELDS.profile` omits `socialShape` and `socials` from the theme editor so real stalls edit them in `/dashboard/stall/social-icons`. | Controlled via `StallSocialIconsEditor.tsx`. |

---

## 2. Target Tier Matrix (Founder Rule, 20 Dec 2026)

| Feature | Basic (free) | Plus | Pro |
| --- | --- | --- | --- |
| **Button presets** | Short free preset list only (e.g. `Classic Pill`, `Clean Rounded`, `Soft Neutral`). **No custom button builder.** | More shapes & styles (`outline`, `soft`, `hard-shadow`, `square`, `text`) + selected theme packs | All shapes, styles & extras, **including Mochi Cat cat-style buttons** (Add to cart, Buy, Make offer, Message seller) |
| **Custom button colours** | — (follows palette) | ✓ | ✓ |
| **Custom button corner/shadow tweaks** | — | — | ✓ |
| **Social icon shapes** | Free basics (`circle`, `square`) | All shapes (`circle`, `square`, `plain`, `outline`) | All shapes + themed packs |
| **Social icon colours** | — (follows theme palette) | ✓ (all icons + per icon) | ✓ (all icons + per icon) |
| **Mochi Cat cat-style buttons** | — (locked, Pro hint) | — (locked, Pro hint) | ✓ |

---

## 3. What Needs a Plan Gate (for Kai to Wire)

1. **`lib/stalls/plans.ts`**:
   - Add `buttonTier: "basic_presets" | "plus_styles" | "pro_all"` (or `allowedButtonStyles` + `allowButtonPacks` + `allowCatButtons`).
   - Add `allowedSocialShapes: readonly StallSocialShape[]` (Basic: `["circle", "square"]`; Plus/Pro: all 4).
2. **`lib/stalls/look.ts`**:
   - Define `STALL_BASIC_BUTTON_PRESETS` (short fixed list, e.g. 3 presets mapped to safe `buttonStyle` + palette colour pairs).
   - Add optional `buttonPack` token (`"none" | "mochi-cat"`).
   - In `applyStallPlanToConfig`, enforce:
     - Basic: reject any `buttonStyle` outside the free preset list and strip `buttonPack` / custom button colours.
     - Plus: allow all 7 `STALL_BUTTON_STYLES` and Plus packs; strip `buttonPack: "mochi-cat"` (Pro-only).
     - Pro: allow everything.
3. **`app/api/dashboard/stores/[id]/stall-settings/route.ts`**:
   - Clamp `stall_social_config.shape` to `limits.allowedSocialShapes` server-side for Basic stalls (matching how `allowSocialIconColours` is already enforced).
4. **`components/theme-editor/ThemeFieldEditor.tsx` & `StallSocialIconsEditor.tsx`**:
   - Replace the plain `<Select>` for `buttonStyle` with a visual button preset picker showing the 3 picker states below.
   - Gate `plain` and `outline` social shapes on Basic in `StallSocialIconsEditor.tsx` with a clear `Plus` badge and upgrade hint.

---

## 4. Picker States Design

No emojis. Use crisp Lucide SVG icons (`Check`, `Lock`, `ArrowUpRight`) and live mini-button previews rendered with CSS.

### State A: Free Preset List (Basic)
- Heading: `Button style` with pill badge `Free presets`.
- Short vertical/2-column list of selectable preset cards (44px+ tap height):
  - `Classic Pill` — mini preview pill button using the stall palette.
  - `Clean Rounded` — mini preview 8px-radius button using the stall palette.
  - `Soft Neutral` — mini preview soft-filled button using the stall palette.
- Selected preset has `aria-pressed="true"`, strong border, and `Check` SVG icon.
- Helper line: `Basic stalls pick from these free button styles. Your colours follow your palette.`

### State B: Locked Plus / Pro Options (visible, never hidden)
- Rendered in two compact groups beneath the free list:
  - **Plus styles** (badge: `Plus`): `Outline`, `Square`, `Hard shadow`, `Underlined text`, `Custom button colours`.
  - **Pro extras** (badge: `Pro`): `Mochi Cat buttons` (preview of Add to cart, Buy, Make offer, Message seller silhouette), `Extra theme button packs`.
- Each locked row/tile:
  - Shows a muted live mini-preview so sellers see what they unlock.
  - Has `aria-disabled="true"` (cannot select directly), a `Lock` SVG icon, and its plan tag (`Plus` or `Pro`).
  - Does not silently fail; clicking or tapping the group shows/links directly to `/dashboard/stall/plan?plan=plus` or `/dashboard/stall/plan?plan=pro`.

### State C: Unlocked (Plus / Pro)
- **Plus**: Free presets + Plus styles are all selectable with `aria-pressed="true"`; Pro extras remain visibly locked with the `Pro` badge and `Upgrade to Pro` link.
- **Pro**: Every preset, style, custom colour control, and pack (including Mochi Cat cat-style buttons) is selectable with no lock icons.

### Social Icon Shape Picker (in `/dashboard/stall/social-icons`)
- Basic: `Circle` and `Square` active; `Plain` and `Outline` show muted button + `Lock` icon + `Plus` pill badge + link to `/dashboard/stall/plan?plan=plus`.
- Plus / Pro: All 4 shapes active (current behaviour).
