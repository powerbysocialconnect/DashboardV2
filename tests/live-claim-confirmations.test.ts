import test from "node:test";
import assert from "node:assert/strict";
import { getThemeByCode, THEME_REGISTRY } from "../lib/themes/registry";
import {
  buildDefaultThemeConfig,
  mergeThemeConfigWithDefaults,
} from "../lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig, validateThemeConfig } from "../lib/themes/validateThemeConfig";
import {
  applyLiveHonestCartConfig,
  applyLiveHonestProductPageConfig,
  applyLiveHonestWords,
  applySectionFieldEdit,
  CLAIM_HINT,
  CONFIRMED_HINT,
  CONFIRMED_SAMPLES_KEY,
  getLiveSampleFieldState,
  isClaimSampleField,
  toggleConfirmedSample,
} from "../lib/themes/liveHonestWords";
import {
  createInitialEditorHistoryState,
  editorHistoryReducer,
  type EditorSnapshot,
} from "../lib/themes/useEditorHistory";
import type { ThemeDefinition } from "../lib/themes/types";

/** Every theme, preview-only drafts included: they must be honest before they go live. */
const everyTheme = (): ThemeDefinition[] => Array.from(new Set(Object.values(THEME_REGISTRY)));

const ALL_CODES = [
  "beauty-klub",
  "core",
  "glowing",
  "morrowfen",
  "motion",
  "northform",
  "repvale",
  "pegandgable",
  "rosethimble",
  "sableacre",
  "shop-base",
  "velune",
];

const HINTED_TYPES = new Set(["text", "textarea", "richtext", "repeater"]);

function sectionsFromMap(
  sectionsMap: Record<string, Record<string, unknown>>,
  theme: ThemeDefinition
): Record<string, any>[] {
  return theme.editableSections.map((def) => ({
    id: def.id,
    type: def.type,
    ...(sectionsMap[def.id] || {}),
  }));
}

interface SampleField {
  sectionId: string;
  sectionType: string;
  fieldKey: string;
  value: unknown;
  claim: boolean;
}

/** Every default field that the editor flags as sample words, per theme. */
function sampleFieldsOf(theme: ThemeDefinition): SampleField[] {
  const defaults = buildDefaultThemeConfig(theme);
  const out: SampleField[] = [];
  for (const def of theme.editableSections) {
    const values = defaults.sections[def.id] ?? {};
    for (const field of def.fields) {
      if (!HINTED_TYPES.has(field.type)) continue;
      const value = values[field.key] ?? field.defaultValue;
      const state = getLiveSampleFieldState(theme.code, String(def.type), def.id, field.key, value, {
        ...values,
        id: def.id,
        type: def.type,
      });
      if (!state || state.kind !== "sample") continue;
      out.push({
        sectionId: def.id,
        sectionType: String(def.type),
        fieldKey: field.key,
        value,
        claim: !state.canConfirm,
      });
    }
  }
  return out;
}

function withConfirmation(
  theme: ThemeDefinition,
  fields: SampleField[]
): Record<string, Record<string, unknown>> {
  const defaults = buildDefaultThemeConfig(theme);
  const sections: Record<string, Record<string, unknown>> = JSON.parse(
    JSON.stringify(defaults.sections)
  );
  for (const f of fields) {
    const s = sections[f.sectionId] ?? (sections[f.sectionId] = {});
    s.enabled = true;
    s[CONFIRMED_SAMPLES_KEY] = toggleConfirmedSample(s, f.fieldKey, true);
  }
  return sections;
}

test("Claim fields are recognised by section/field and by claim wording", () => {
  assert.equal(isClaimSampleField("announcement_bar", "text", "Welcome"), true);
  assert.equal(isClaimSampleField("service_features", "items", []), true);
  assert.equal(isClaimSampleField("logo_cloud", "logos", []), true);
  assert.equal(isClaimSampleField("bk_brand_strip", "items", []), true);
  assert.equal(isClaimSampleField("testimonials", "items", []), true);
  assert.equal(isClaimSampleField("bk_product_accordions", "items", []), true);
  assert.equal(isClaimSampleField("bk_countdown_banners", "caption", "Left until the end of the sale"), true);
  assert.equal(isClaimSampleField("footer", "brandName", "Beauty Klub"), true);
  // Claim wording in an otherwise normal field (offer line in a newsletter subheading)
  assert.equal(
    isClaimSampleField("newsletter", "subheading", "Early access and 10% off your first order."),
    true
  );
  // Named collections/programmes and product material or finish claims (Sage review)
  for (const claim of [
    "The Legacy Capsule",
    "Creator's Club Vol. 3",
    "Human hair bundles and edits chosen for movement, shine and wear.",
    "Linen layers in clay, sage and stone.",
    "A milky serum for a dewy finish.",
    "A high-rise training layer with a soft matte finish.",
    "Golden skincare for a luminous, lasting finish.",
  ]) {
    assert.equal(isClaimSampleField("hero", "overlayHeading", claim), true, claim);
  }
  // Normal headings and buttons are not claims
  assert.equal(isClaimSampleField("hero", "overlayHeading", "A quieter kind of care."), false);
  assert.equal(isClaimSampleField("featured_products", "heading", "Cabinet Essentials"), false);
  assert.equal(isClaimSampleField("hero", "ctaLabel", "Shop the edit"), false);
});

test("All 9 themes: a claim field can never go live through a saved confirmation", () => {
  const themes = everyTheme().filter((t) => ALL_CODES.includes(t.code));
  assert.equal(themes.length, 12);
  let totalClaims = 0;

  for (const theme of themes) {
    const claims = sampleFieldsOf(theme).filter((f) => f.claim);
    totalClaims += claims.length;
    if (claims.length === 0) continue;
    const sections = withConfirmation(theme, claims);
    const defaults = buildDefaultThemeConfig(theme);

    // Editor: claim hint, no button
    for (const f of claims) {
      const state = getLiveSampleFieldState(theme.code, f.sectionType, f.sectionId, f.fieldKey, f.value, {
        ...sections[f.sectionId],
        id: f.sectionId,
        type: f.sectionType,
      });
      // Some sample announcements have plain words to fall back on, so their hint names them.
      const fallbackWords = ({ repvale: "Explore the collection", pegandgable: "Explore the shop" } as Record<string, string>)[theme.code];
      const expected =
        fallbackWords && f.sectionType === "announcement_bar" && f.fieldKey === "text"
          ? `Sample words. Until you write your own, your live store shows "${fallbackWords}".`
          : CLAIM_HINT;
      assert.deepEqual(
        state,
        { kind: "sample", text: expected, canConfirm: false },
        `${theme.code}.${f.sectionId}.${f.fieldKey} should be a claim with no button`
      );
    }

    // Validation (save) strips the claim confirmation
    const validation = validateThemeConfig(theme, { tokens: defaults.tokens, sections });
    for (const f of claims) {
      const kept = (validation.sanitized.sections[f.sectionId] ?? {})[CONFIRMED_SAMPLES_KEY] as
        | string[]
        | undefined;
      assert.ok(!kept?.includes(f.fieldKey), `validate kept ${theme.code}.${f.sectionId}.${f.fieldKey}`);
    }

    // Stored config written before this rule (bypassing validation) is also cleaned on read
    const stored = { tokens: defaults.tokens, sections };
    const cleaned = sanitizeStoredConfig(theme, stored as any);
    const merged = mergeThemeConfigWithDefaults(theme, stored as any);
    for (const f of claims) {
      const c = (cleaned.sections[f.sectionId] ?? {})[CONFIRMED_SAMPLES_KEY] as string[] | undefined;
      const m = (merged.sections[f.sectionId] ?? {})[CONFIRMED_SAMPLES_KEY] as string[] | undefined;
      assert.ok(!c?.includes(f.fieldKey), `sanitize kept ${theme.code}.${f.sectionId}.${f.fieldKey}`);
      assert.ok(!m?.includes(f.fieldKey), `merge kept ${theme.code}.${f.sectionId}.${f.fieldKey}`);
    }

    // Live filter ignores a confirmation injected straight into the sections
    const withConfirm = applyLiveHonestWords({
      themeCode: theme.code,
      sections: sectionsFromMap(sections, theme),
      settings: {},
      isPreview: false,
    });
    const withoutConfirm = applyLiveHonestWords({
      themeCode: theme.code,
      sections: sectionsFromMap(sections, theme).map((s) => {
        const { [CONFIRMED_SAMPLES_KEY]: _omit, ...rest } = s;
        return rest;
      }),
      settings: {},
      isPreview: false,
    });
    for (const f of claims) {
      const a = withConfirm.sections.find((s) => s.id === f.sectionId);
      const b = withoutConfirm.sections.find((s) => s.id === f.sectionId);
      assert.deepEqual(
        a?.[f.fieldKey],
        b?.[f.fieldKey],
        `live kept claim ${theme.code}.${f.sectionId}.${f.fieldKey}`
      );
      assert.equal(a?.enabled, b?.enabled, `live enabled differs for ${theme.code}.${f.sectionId}`);
    }
  }
  // The rule must actually bite: announcement bars, service items, press logos, brands...
  assert.ok(totalClaims >= 15, `expected many claim fields across themes, found ${totalClaims}`);
});

test("All 9 themes: normal headings and buttons can still be kept with a confirmation", () => {
  const themes = everyTheme().filter((t) => ALL_CODES.includes(t.code));
  for (const theme of themes) {
    const normal = sampleFieldsOf(theme).filter((f) => !f.claim && typeof f.value === "string");
    if (theme.code === "core" || theme.code === "northform" || theme.code === "shop-base") {
      // Defaults already neutral: nothing for the owner to confirm.
      assert.equal(normal.length, 0, `${theme.code} defaults are already neutral`);
      continue;
    }
    assert.ok(normal.length > 0, `${theme.code} should have at least one confirmable heading`);
    const sections = withConfirmation(theme, normal);
    const defaults = buildDefaultThemeConfig(theme);

    const validation = validateThemeConfig(theme, { tokens: defaults.tokens, sections });
    assert.equal(validation.valid, true, JSON.stringify(validation.errors));
    const reloaded = mergeThemeConfigWithDefaults(
      theme,
      sanitizeStoredConfig(theme, validation.sanitized as any)
    );
    const live = applyLiveHonestWords({
      themeCode: theme.code,
      sections: sectionsFromMap(reloaded.sections, theme),
      settings: {},
      isPreview: false,
    });
    for (const f of normal) {
      assert.ok(
        ((reloaded.sections[f.sectionId] ?? {})[CONFIRMED_SAMPLES_KEY] as string[]).includes(f.fieldKey),
        `${theme.code}.${f.sectionId}.${f.fieldKey} confirmation lost on save/reload`
      );
      const liveSection = live.sections.find((s) => s.id === f.sectionId);
      assert.equal(liveSection?.[f.fieldKey], f.value, `${theme.code}.${f.sectionId}.${f.fieldKey} not kept live`);
      const state = getLiveSampleFieldState(theme.code, f.sectionType, f.sectionId, f.fieldKey, f.value, {
        ...reloaded.sections[f.sectionId],
        id: f.sectionId,
        type: f.sectionType,
      });
      assert.deepEqual(state, { kind: "confirmed", text: CONFIRMED_HINT });
    }
  }
});

test("Cart drawer and product page claim confirmations are ignored on the live store", () => {
  // Cart drawer delivery messages (Morrow Fen sample wording)
  const morrow = getThemeByCode("morrowfen")!;
  const cart = {
    ...(morrow.cartDrawer as any),
    [CONFIRMED_SAMPLES_KEY]: ["freeDeliveryUnlockedMessage", "freeDeliveryRemainingMessage"],
  };
  const liveSettings = applyLiveHonestWords({
    themeCode: "morrowfen",
    sections: [],
    settings: { cartDrawer: cart },
    isPreview: false,
  }).settings.cartDrawer as Record<string, unknown>;
  assert.equal(liveSettings.freeDeliveryUnlockedMessage, "Free delivery unlocked");
  assert.equal(liveSettings.freeDeliveryRemainingMessage, "{amount} away from free delivery");
  const liveCart = applyLiveHonestCartConfig(cart, false, "morrowfen");
  assert.equal(liveCart.freeDeliveryUnlockedMessage, "Free delivery unlocked");
  assert.equal(liveCart.freeDeliveryThreshold, 0);

  // Product page trust row (Glowing sample wording)
  const glowing = getThemeByCode("glowing")!;
  const pdp = {
    ...(glowing.productPage as any),
    trustRowEnabled: true,
    [CONFIRMED_SAMPLES_KEY]: ["trustRowItems"],
  };
  const livePdp = applyLiveHonestWords({
    themeCode: "glowing",
    sections: [],
    settings: { productPage: pdp },
    isPreview: false,
  }).settings.productPage as Record<string, unknown>;
  assert.deepEqual(livePdp.trustRowItems, []);
  assert.equal(livePdp.trustRowEnabled, false);
  const livePdp2 = applyLiveHonestProductPageConfig(pdp, false, "glowing");
  assert.deepEqual(livePdp2.trustRowItems, []);

  // Beauty Klub cart drawer and product page sections are covered too
  const bk = getThemeByCode("beauty-klub")!;
  const bkDefaults = buildDefaultThemeConfig(bk);
  const bkSections = JSON.parse(JSON.stringify(bkDefaults.sections));
  bkSections.product_accordions[CONFIRMED_SAMPLES_KEY] = ["items"];
  bkSections.cart_drawer[CONFIRMED_SAMPLES_KEY] = ["promoReward", "promoTemplate", "deliveryNote"];
  const v = validateThemeConfig(bk, { tokens: bkDefaults.tokens, sections: bkSections });
  assert.equal(v.sanitized.sections.product_accordions[CONFIRMED_SAMPLES_KEY], undefined);
  assert.equal(v.sanitized.sections.cart_drawer[CONFIRMED_SAMPLES_KEY], undefined);
  const liveBk = applyLiveHonestWords({
    themeCode: "beauty-klub",
    sections: sectionsFromMap(bkSections, bk),
    settings: {},
    isPreview: false,
  });
  const acc = liveBk.sections.find((s) => s.id === "product_accordions");
  for (const item of acc.items as Array<{ body?: string }>) {
    assert.ok(
      !["ceramides, squalane and oat lipids.", "50 ml | 1.7 fl. oz."].includes(
        String(item.body ?? "").toLowerCase()
      )
    );
  }
});

test("Editing confirmed words drops the confirmation; same value keeps it", () => {
  const section = {
    overlayHeading: "A quieter kind of care.",
    eyebrow: "The Bathing Cabinet",
    [CONFIRMED_SAMPLES_KEY]: ["overlayHeading", "eyebrow"],
  };
  const same = applySectionFieldEdit(section, "overlayHeading", "A quieter kind of care.");
  assert.deepEqual(same[CONFIRMED_SAMPLES_KEY], ["overlayHeading", "eyebrow"]);
  const edited = applySectionFieldEdit(section, "overlayHeading", "Oak, made slowly.");
  assert.deepEqual(edited[CONFIRMED_SAMPLES_KEY], ["eyebrow"]);
  const both = applySectionFieldEdit(edited, "eyebrow", "Workshop");
  assert.equal(CONFIRMED_SAMPLES_KEY in both, false);
  // Other fields don't touch confirmations
  const other = applySectionFieldEdit(section, "ctaLabel", "Shop");
  assert.deepEqual(other[CONFIRMED_SAMPLES_KEY], ["overlayHeading", "eyebrow"]);
  // Field never stored (default shown) then edited: confirmation dropped
  const unstored = applySectionFieldEdit({ [CONFIRMED_SAMPLES_KEY]: ["heading"] }, "heading", "Mine");
  assert.equal(CONFIRMED_SAMPLES_KEY in unstored, false);
});

test("Undo works before save, after save and reload, and with the editor's own undo/redo", () => {
  const sable = getThemeByCode("sableacre")!;
  const defaults = buildDefaultThemeConfig(sable);
  const heroDef = sable.editableSections.find((s) => s.id === "hero")!;
  const stateOf = (sections: Record<string, Record<string, unknown>>) =>
    getLiveSampleFieldState("sableacre", "hero", "hero", "overlayHeading", sections.hero.overlayHeading, {
      ...sections.hero,
      id: "hero",
      type: heroDef.type,
    });
  const liveHeading = (sections: Record<string, Record<string, unknown>>) =>
    applyLiveHonestWords({
      themeCode: "sableacre",
      sections: sectionsFromMap(sections, sable),
      settings: {},
      isPreview: false,
    }).sections.find((s) => s.id === "hero")!.overlayHeading;

  // Editor helper mirroring ThemeEditor.updateSectionField
  const edit = (
    sections: Record<string, Record<string, unknown>>,
    key: string,
    value: unknown
  ) => ({ ...sections, hero: applySectionFieldEdit(sections.hero, key, value) });

  let sections: Record<string, Record<string, unknown>> = JSON.parse(JSON.stringify(defaults.sections));
  assert.equal(stateOf(sections)?.kind, "sample");

  // Click "Use these words"
  const snap = (s: typeof sections): EditorSnapshot => ({
    themeCode: "sableacre",
    tokens: defaults.tokens,
    sections: s,
    sectionOrder: [],
    logoUrl: "",
  });
  let history = createInitialEditorHistoryState(snap(sections));
  sections = edit(sections, CONFIRMED_SAMPLES_KEY, toggleConfirmedSample(sections.hero, "overlayHeading", true));
  history = editorHistoryReducer(history, { type: "push", snapshot: snap(sections) });
  assert.deepEqual(stateOf(sections), { kind: "confirmed", text: CONFIRMED_HINT });
  assert.equal(liveHeading(sections), "A quieter kind of care.");

  // Undo button before save
  const undone = edit(sections, CONFIRMED_SAMPLES_KEY, toggleConfirmedSample(sections.hero, "overlayHeading", false));
  assert.equal(CONFIRMED_SAMPLES_KEY in undone.hero, false);
  assert.equal(stateOf(undone)?.kind, "sample");
  assert.equal(liveHeading(undone), "The new collection");

  // Editor undo/redo (Ctrl+Z / Ctrl+Shift+Z and the toolbar buttons)
  history = editorHistoryReducer(history, { type: "undo" });
  assert.equal(stateOf(history.present.sections)?.kind, "sample");
  history = editorHistoryReducer(history, { type: "redo" });
  assert.equal(stateOf(history.present.sections)?.kind, "confirmed");

  // Save and reload, still confirmed
  const v = validateThemeConfig(sable, { tokens: defaults.tokens, sections });
  assert.equal(v.valid, true, JSON.stringify(v.errors));
  let reloaded = mergeThemeConfigWithDefaults(sable, sanitizeStoredConfig(sable, v.sanitized as any))
    .sections as Record<string, Record<string, unknown>>;
  assert.equal(stateOf(reloaded)?.kind, "confirmed");
  assert.equal(liveHeading(reloaded), "A quieter kind of care.");

  // Undo after reload, then save and reload again: back to neutral live words
  reloaded = edit(reloaded, CONFIRMED_SAMPLES_KEY, toggleConfirmedSample(reloaded.hero, "overlayHeading", false));
  const v2 = validateThemeConfig(sable, { tokens: defaults.tokens, sections: reloaded });
  const reloaded2 = mergeThemeConfigWithDefaults(sable, sanitizeStoredConfig(sable, v2.sanitized as any))
    .sections as Record<string, Record<string, unknown>>;
  assert.equal(CONFIRMED_SAMPLES_KEY in reloaded2.hero, false);
  assert.equal(stateOf(reloaded2)?.kind, "sample");
  assert.equal(liveHeading(reloaded2), "The new collection");

  // Changing the words after confirming drops the confirmation
  const changed = edit(sections, "overlayHeading", "Oak, made slowly.");
  assert.equal(CONFIRMED_SAMPLES_KEY in changed.hero, false);
  assert.equal(liveHeading(changed), "Oak, made slowly.");
});
