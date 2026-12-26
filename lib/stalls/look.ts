/**
 * PixeoCommerce Stalls: how a stall looks, and who may change it.
 *
 * One place for both jobs:
 *  1. resolveStallLook: theme settings in, CSS variables and data attributes out. Stall styles only
 *     read these, so no theme has a colour, font or background of its own in code.
 *  2. applyStallPlanToConfig: what each plan may change. It runs when a look is saved and again when
 *     a stall is shown, so an API call or a downgrade can never leave Basic with a Plus look.
 */
import type {
  ThemeColorPreset,
  ThemeDefinition,
  ThemeFieldDefinition,
  ThemeSectionDefinition,
} from "@/lib/themes/types";
import { getStallPlanLimits } from "./plans";
import { STALL_BUTTON_PACKS, type StallButtonPack } from "./buttonTiers";
import { contrast, isHex, mixHex, normalHex, onColour, luminance } from "./colour";
import { STALL_SETUP_NOT_BOOKED_ERROR } from "./setupService";

// ─── Setting keys ───────────────────────────────────────────────────────────

/** The colours every palette must bring. */
export const STALL_MAIN_COLOUR_KEYS = [
  "background",
  "surface",
  "text",
  "muted",
  "accent",
  "accentText",
  "border",
] as const;
export type StallMainColourKey = (typeof STALL_MAIN_COLOUR_KEYS)[number];

/** Colours that follow the palette until the seller picks their own (empty = automatic). */
export const STALL_DETAIL_COLOUR_KEYS = [
  "headingColor",
  "priceColor",
  "soldBg",
  "soldText",
  "cardBg",
  "bannerBg",
  "bannerText",
  "shareBg",
  "shareText",
  "playerBg",
  "playerText",
  "footerBg",
  "footerText",
  "stockBg",
  "stockText",
  "openBg",
  "openText",
  "closedBg",
  "closedText",
] as const;
export type StallDetailColourKey = (typeof STALL_DETAIL_COLOUR_KEYS)[number];

/** Palette extras that have no setting of their own (button settings use the shared button tokens). */
export type StallPaletteExtraKey =
  | "base"
  | "btnBg"
  | "btnText"
  | "btnLine"
  | "btn2Bg"
  | "btn2Text"
  | "btn2Line"
  | "heroPink"
  | "heroLilac"
  | "heroSill"
  | "featureBg"
  | "tintBg";

export type StallPaletteDetails = Partial<Record<StallDetailColourKey | StallPaletteExtraKey, string>>;

export const STALL_BUTTON_STYLES = [
  "pill",
  "rounded",
  "square",
  "outline",
  "soft",
  "hard-shadow",
  "text",
] as const;
export const STALL_CARD_STYLES = ["rounded", "square", "border", "shadow"] as const;
export const STALL_ICON_SETS = ["stamp", "signal", "gel"] as const;
export const STALL_PATTERNS = ["grid", "dots", "stripes", "checks"] as const;
export const STALL_PAGE_BACKGROUNDS = ["none", "gradient", "photo", "pattern", "grain"] as const;
/** "theme" = no background of its own. Plain colour comes from the section colours group. */
export const STALL_SECTION_BACKGROUNDS = ["theme", "gradient", "photo", "pattern", "grain"] as const;

export type StallButtonStyle = (typeof STALL_BUTTON_STYLES)[number];
export type StallCardStyle = (typeof STALL_CARD_STYLES)[number];
export type StallIconSetName = (typeof STALL_ICON_SETS)[number];

/** Section settings added to every stall section; Plus and Pro only. */
export const STALL_SECTION_BG_KEYS = ["bgKind", "bgFrom", "bgTo", "bgImage", "bgPattern"] as const;
/** Section headings a seller may rename on Plus and Pro. */
const HEADING_FIELD_KEYS = new Set(["heading", "kicker"]);

const BANNER_HEIGHTS: Record<string, [string, string]> = {
  short: ["260px", "160px"],
  regular: ["362px", "208px"],
  tall: ["440px", "260px"],
};
const SPACING: Record<string, [string, string]> = {
  compact: ["26px", "18px"],
  regular: ["38px", "26px"],
  roomy: ["58px", "40px"],
};
/** Panels, then cards and photos. */
const CORNERS: Record<string, [string, string]> = {
  none: ["0px", "0px"],
  small: ["8px", "6px"],
  medium: ["16px", "12px"],
  large: ["22px", "18px"],
  extra: ["30px", "26px"],
};

// ─── Small readers ──────────────────────────────────────────────────────────

type Values = Record<string, unknown>;

function tokenDefault(themeDef: ThemeDefinition, key: string): string {
  return themeDef.editableTokens?.find((t) => t.key === key)?.defaultValue ?? "";
}

function readString(themeDef: ThemeDefinition, tokens: Values, key: string): string {
  const own = tokens[key];
  return typeof own === "string" && own.trim() ? own.trim() : tokenDefault(themeDef, key);
}

function readOption<T extends string>(themeDef: ThemeDefinition, tokens: Values, key: string, allowed: readonly T[]): T {
  const own = tokens[key];
  if (typeof own === "string" && (allowed as readonly string[]).includes(own)) return own as T;
  const def = tokenDefault(themeDef, key);
  return ((allowed as readonly string[]).includes(def) ? def : allowed[0]) as T;
}

let warnedMissingSupabaseUrl = false;

/**
 * True only for local `/themes/...` assets or our Supabase public storage bucket.
 * Blocks third-party hosts so sellers cannot inject tracking pixels via background or item URLs.
 */
export function isAllowedStallAssetUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const v = value.trim();
  if (!v || /["'\\\s()<>]/.test(v)) return false;
  if (v.startsWith("/themes/")) {
    return !v.includes("..") && !v.startsWith("//");
  }
  try {
    const parsed = new URL(v);
    if (parsed.protocol !== "https:") return false;
    if (!parsed.pathname.startsWith("/storage/v1/object/public/")) return false;
    const configured = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (configured) {
      const allowedHost = new URL(configured).hostname.toLowerCase();
      return parsed.hostname.toLowerCase() === allowedHost;
    }
    if (typeof window === "undefined" && !warnedMissingSupabaseUrl) {
      warnedMissingSupabaseUrl = true;
      console.warn(
        "[stalls] NEXT_PUBLIC_SUPABASE_URL is unset; falling back to *.supabase.co host check in isAllowedStallAssetUrl."
      );
    }
    return /^[a-z0-9-]+\.supabase\.co$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

/** A web address that is safe inside url("…"): our own /themes/ files or Supabase storage only. */
export function safeCssUrl(value: unknown): string {
  if (!isAllowedStallAssetUrl(value)) return "";
  return `url("${String(value).trim()}")`;
}

const SAFE_FONT = /^[A-Za-z0-9 ,-]{1,60}$/;
function fontStack(name: string): string {
  const n = SAFE_FONT.test(name) ? name : "system-ui";
  if (n === "system-ui") return "system-ui, sans-serif";
  const serif = /georgia|garamond|serif|lora|merriweather|gelasio|baskerville|bodoni|playfair|crimson|times/i.test(n) && !/sans/i.test(n);
  return `"${n}", ${serif ? "Georgia, serif" : "system-ui, sans-serif"}`;
}

// ─── Palettes ───────────────────────────────────────────────────────────────

export type StallMainColours = Record<StallMainColourKey, string>;

function presetMain(preset: ThemeColorPreset, themeDef: ThemeDefinition): StallMainColours {
  const out = {} as StallMainColours;
  for (const key of STALL_MAIN_COLOUR_KEYS) {
    out[key] = (preset[key] ?? tokenDefault(themeDef, key)).toUpperCase();
  }
  return out;
}

/** The ready-made palette these colours are, if they are one. */
export function findStallPalette(themeDef: ThemeDefinition, tokens: Values): ThemeColorPreset | undefined {
  const now = STALL_MAIN_COLOUR_KEYS.map((key) => normalHex(readString(themeDef, tokens, key)));
  return themeDef.brandingSpec?.colorPresets?.find((preset) => {
    const main = presetMain(preset, themeDef);
    return STALL_MAIN_COLOUR_KEYS.every((key, i) => normalHex(main[key]) === now[i]);
  });
}

/** Moves a colour towards black or white until it can be read on `bg`. */
function readableOn(colour: string, bg: string, ratio: number): string {
  const target = luminance(bg) > 0.35 ? "#000000" : "#FFFFFF";
  for (let step = 0; step <= 10; step += 1) {
    const candidate = mixHex(colour, target, step / 10);
    if (contrast(candidate, bg) >= ratio) return candidate;
  }
  return target;
}

/** The same palette for the other mode: its ink becomes the page and its page becomes the ink. */
export function flipStallColours(c: StallMainColours): StallMainColours {
  const toDark = luminance(c.background) > 0.35;
  const background = toDark ? mixHex(c.text, "#000000", 0.35) : mixHex(c.text, "#FFFFFF", 0.35);
  const text = toDark ? mixHex(c.background, "#FFFFFF", 0.4) : mixHex(c.background, "#000000", 0.2);
  const surface = mixHex(background, c.accent, toDark ? 0.16 : 0.1);
  const accent = readableOn(c.accent, background, 4.5);
  return {
    background,
    surface,
    text,
    muted: readableOn(mixHex(text, background, 0.3), surface, 4.6),
    accent,
    accentText: onColour(accent, background, text),
    border: mixHex(background, text, 0.4),
  };
}

// ─── The look ───────────────────────────────────────────────────────────────

export interface StallLook {
  colours: StallMainColours & Record<StallDetailColourKey, string>;
  mode: "light" | "dark";
  buttonStyle: StallButtonStyle;
  /** "mochi-cat" restyles the buttons as cat-style buttons (Pro). */
  buttonPack: StallButtonPack;
  cardStyle: StallCardStyle;
  iconSet: StallIconSetName;
  pageBackground: (typeof STALL_PAGE_BACKGROUNDS)[number];
  headingFont: string;
  bodyFont: string;
  /** Inline CSS variables for the stall root; everything inside inherits them. */
  vars: Record<string, string>;
  /** data-stall-* attributes for the stall root. */
  attrs: Record<string, string>;
}

export function patternCss(pattern: string, colour: string): { image: string; size: string } {
  const line = `color-mix(in srgb, ${colour} 11%, transparent)`;
  const faint = `color-mix(in srgb, ${colour} 7%, transparent)`;
  switch (pattern) {
    case "dots":
      return { image: `radial-gradient(circle, ${line} 1.6px, transparent 2px)`, size: "18px 18px" };
    case "stripes":
      return {
        image: `repeating-linear-gradient(135deg, ${line} 0 2px, transparent 2px 16px)`,
        size: "auto",
      };
    case "checks":
      return {
        image: `conic-gradient(${line} 25%, transparent 0 50%, ${line} 0 75%, transparent 0)`,
        size: "44px 44px",
      };
    default:
      return {
        // Square grid with a faint diagonal lattice, as in Iris's customisation mockup.
        image: `radial-gradient(circle at 0 0, ${line} 2.4px, transparent 3px), linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px), linear-gradient(45deg, transparent calc(50% - 0.5px), ${faint} 50%, transparent calc(50% + 0.5px)), linear-gradient(-45deg, transparent calc(50% - 0.5px), ${faint} 50%, transparent calc(50% + 0.5px))`,
        size: "56px 56px",
      };
  }
}

export function resolveStallLook(themeDef: ThemeDefinition, tokens: Values): StallLook {
  const palette = findStallPalette(themeDef, tokens);
  let main = {} as StallMainColours;
  for (const key of STALL_MAIN_COLOUR_KEYS) {
    const value = readString(themeDef, tokens, key);
    main[key] = isHex(value) ? normalHex(value) : normalHex(tokenDefault(themeDef, key));
  }
  const wanted = readOption(themeDef, tokens, "colorMode", ["auto", "light", "dark"] as const);
  let dark = luminance(main.background) <= 0.35;
  let details: StallPaletteDetails = palette?.details ?? {};
  if (wanted !== "auto" && (wanted === "dark") !== dark) {
    main = flipStallColours(main);
    dark = !dark;
    details = {};
  }

  const deep = luminance(main.background) < luminance(main.text) ? main.background : main.text;
  const pale = deep === main.background ? main.text : main.background;
  const base = details.base ?? mixHex(main.background, dark ? main.surface : "#FFFFFF", dark ? 0.4 : 0.65);
  const auto: Record<StallDetailColourKey, string> = {
    headingColor: main.text,
    priceColor: main.text,
    soldBg: mixHex(deep, "#000000", 0.25),
    soldText: pale,
    cardBg: base,
    bannerBg: deep,
    bannerText: pale,
    shareBg: mixHex(main.surface, main.accent, 0.08),
    shareText: main.text,
    playerBg: mixHex(deep, "#000000", 0.25),
    playerText: pale,
    footerBg: main.background,
    footerText: main.muted,
    stockBg: mixHex(main.background, main.accent, 0.18),
    stockText: main.text,
    openBg: tokenDefault(themeDef, "openBg"),
    openText: tokenDefault(themeDef, "openText"),
    closedBg: tokenDefault(themeDef, "closedBg"),
    closedText: tokenDefault(themeDef, "closedText"),
  };
  const detail = {} as Record<StallDetailColourKey, string>;
  for (const key of STALL_DETAIL_COLOUR_KEYS) {
    const own = tokens[key];
    detail[key] = isHex(own) ? normalHex(own) : normalHex(details[key] ?? auto[key]);
  }

  const buttonStyle = readOption(themeDef, tokens, "buttonStyle", STALL_BUTTON_STYLES);
  const buttonPack = readOption(themeDef, tokens, "buttonPack", STALL_BUTTON_PACKS);
  const cardStyle = readOption(themeDef, tokens, "cardStyle", STALL_CARD_STYLES);
  const iconSet = readOption(themeDef, tokens, "iconSet", STALL_ICON_SETS);
  const pageBackground = readOption(themeDef, tokens, "bgStyle", STALL_PAGE_BACKGROUNDS);
  const hard = buttonStyle === "hard-shadow";

  const ownButton = (key: string) => (isHex(tokens[key]) ? normalHex(tokens[key]) : "");
  const fill = ownButton("buttonFill");
  const fill2 = ownButton("button2Fill");
  const btnBg = fill || details.btnBg || main.accent;
  const btn2Bg = fill2 || details.btn2Bg || (hard ? base : main.surface);

  const headingFont = readString(themeDef, tokens, "headingFont") || "system-ui";
  const bodyFont = readString(themeDef, tokens, "bodyFont") || "system-ui";
  const banner = BANNER_HEIGHTS[readOption(themeDef, tokens, "bannerHeight", ["regular", "short", "tall"] as const)];
  const spacing = SPACING[readOption(themeDef, tokens, "spacing", ["regular", "compact", "roomy"] as const)];
  const corners = CORNERS[readOption(themeDef, tokens, "corners", ["medium", "none", "small", "large", "extra"] as const)];
  const columns = readOption(themeDef, tokens, "gridColumns", ["4", "3", "2"] as const);
  const italic = readOption(themeDef, tokens, "headingStyle", ["normal", "italic"] as const) === "italic";
  const patternName = readOption(themeDef, tokens, "bgPattern", STALL_PATTERNS);
  const pattern = patternCss(patternName, main.accent);
  const bgTo = ownButton("bgTo") || mixHex(main.background, main.accent, 0.22);
  const photo = pageBackground === "photo" ? safeCssUrl(tokens.bgPhotoUrl) : "";

  const vars: Record<string, string> = {
    "--stall-bg": main.background,
    "--stall-panel": main.surface,
    "--stall-ink": main.text,
    "--stall-mute": main.muted,
    // The same inks again for panels and cards, which keep them when a section has its own background.
    "--stall-panel-ink": main.text,
    "--stall-panel-mute": main.muted,
    "--stall-panel-head": detail.headingColor,
    "--stall-panel-price": detail.priceColor,
    "--stall-accent": main.accent,
    "--stall-buttonink": main.accentText,
    "--stall-line": main.border,
    "--stall-base": base,
    "--stall-hero": detail.bannerText,
    "--stall-hero-bg": detail.bannerBg,
    "--stall-share": detail.shareBg,
    "--stall-share-ink": detail.shareText,
    "--stall-head-ink": detail.headingColor,
    "--stall-price": detail.priceColor,
    "--stall-sold-bg": detail.soldBg,
    "--stall-sold-ink": detail.soldText,
    "--stall-card-bg": detail.cardBg,
    "--stall-player-bg": detail.playerBg,
    "--stall-player-ink": detail.playerText,
    "--stall-footer-bg": detail.footerBg,
    "--stall-footer-ink": detail.footerText,
    "--stall-stock-bg": detail.stockBg,
    "--stall-stock-ink": detail.stockText,
    "--stall-open-bg": detail.openBg,
    "--stall-open-ink": detail.openText,
    "--stall-closed-bg": detail.closedBg,
    "--stall-closed-ink": detail.closedText,
    "--stall-btn-bg": btnBg,
    "--stall-btn-ink": ownButton("buttonText") || (fill ? onColour(fill, main.text, main.background) : details.btnText || main.accentText),
    "--stall-btn-line": hard ? main.text : fill || details.btnLine || btnBg,
    "--stall-btn2-bg": btn2Bg,
    "--stall-btn2-ink": ownButton("button2Text") || (fill2 ? onColour(fill2, main.text, main.background) : details.btn2Text || main.text),
    "--stall-btn2-line": hard ? main.text : fill2 || details.btn2Line || main.border,
    "--stall-head": fontStack(headingFont),
    "--stall-body": fontStack(bodyFont),
    "--stall-head-style": italic ? "italic" : "normal",
    "--stall-head-weight": readOption(themeDef, tokens, "headingWeight", ["400", "700", "900"] as const),
    "--stall-hero-size": italic ? "118px" : "102px",
    "--stall-hero-size-m": italic ? "65px" : "55px",
    "--stall-hero-h": banner[0],
    "--stall-hero-h-m": banner[1],
    "--stall-gap": spacing[0],
    "--stall-gap-m": spacing[1],
    "--stall-radius": corners[0],
    "--stall-card-radius": cardStyle === "square" ? "0px" : corners[1],
    "--stall-pic-radius": corners[1],
    "--stall-cols": columns,
    "--stall-cols-m": "2",
    "--stall-pattern": pattern.image,
    "--stall-pattern-size": pattern.size,
    "--stall-bg-to": bgTo,
  };
  if (photo) vars["--stall-photo"] = photo;
  if (details.heroPink && isHex(details.heroPink)) vars["--stall-hero-pink"] = normalHex(details.heroPink);
  if (details.heroLilac && isHex(details.heroLilac)) vars["--stall-hero-lilac"] = normalHex(details.heroLilac);
  if (details.heroSill && isHex(details.heroSill)) vars["--stall-hero-sill"] = normalHex(details.heroSill);
  if (details.featureBg && isHex(details.featureBg)) vars["--stall-feature-bg"] = normalHex(details.featureBg);
  if (details.tintBg && isHex(details.tintBg)) vars["--stall-tint"] = normalHex(details.tintBg);

  return {
    colours: { ...main, ...detail },
    mode: dark ? "dark" : "light",
    buttonStyle,
    buttonPack,
    cardStyle,
    iconSet,
    pageBackground: pageBackground === "photo" && !photo ? "none" : pageBackground,
    headingFont,
    bodyFont,
    vars,
    attrs: {
      "data-stall-btn": buttonStyle,
      ...(buttonPack !== "none" ? { "data-stall-btn-pack": buttonPack } : {}),
      "data-stall-card": cardStyle,
      "data-stall-bg-style": pageBackground === "photo" && !photo ? "none" : pageBackground,
      "data-stall-pattern": patternName,
      "data-stall-mode": dark ? "dark" : "light",
      ...(ownButton("cardBg") ? { "data-stall-card-fill": "own" } : {}),
    },
  };
}

/** Inline style for one section's own background, or undefined when it has none. */
export function stallSectionBackground(
  section: Values | undefined,
  look: StallLook
): Record<string, string> | undefined {
  const style = (section?.sectionStyle ?? {}) as Values;
  const colour = isHex(style.backgroundColor) ? normalHex(style.backgroundColor) : "";
  const ink = isHex(style.textColor) ? normalHex(style.textColor) : "";
  const kind = String(section?.bgKind ?? "theme");
  const from = isHex(section?.bgFrom) ? normalHex(section?.bgFrom) : colour || look.colours.surface;
  const out: Record<string, string> = {};
  if (kind === "gradient") {
    const to = isHex(section?.bgTo) ? normalHex(section?.bgTo) : mixHex(from, look.colours.accent, 0.3);
    out.backgroundColor = from;
    out.backgroundImage = `linear-gradient(135deg, ${from}, ${to})`;
  } else if (kind === "photo") {
    const url = safeCssUrl(section?.bgImage);
    if (url) {
      out.backgroundColor = from;
      out.backgroundImage = `linear-gradient(color-mix(in srgb, ${from} 62%, transparent), color-mix(in srgb, ${from} 62%, transparent)), ${url}`;
      out.backgroundSize = "cover";
      out.backgroundPosition = "center";
    }
  } else if (kind === "pattern") {
    const p = patternCss(String(section?.bgPattern ?? "grid"), look.colours.accent);
    out.backgroundColor = from;
    out.backgroundImage = p.image;
    out.backgroundSize = p.size;
  } else if (kind === "grain") {
    out.backgroundColor = from;
    out.backgroundImage = 'url("/themes/stall-shared/grain.svg")';
  } else if (colour) {
    out.backgroundColor = colour;
  }
  const hasBackground = Object.keys(out).length > 0;
  const textColour = ink || (hasBackground ? onColour(String(out.backgroundColor), look.colours.text, look.colours.background) : "");
  if (textColour) {
    out.color = textColour;
    out["--stall-ink"] = textColour;
    out["--stall-head-ink"] = textColour;
    out["--stall-price"] = textColour;
    out["--stall-share-ink"] = textColour;
    const behind = String(out.backgroundColor ?? look.colours.background);
    out["--stall-mute"] = `color-mix(in srgb, ${textColour} 82%, ${behind})`;
    out["--stall-share"] = behind;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

// ─── Plan limits ────────────────────────────────────────────────────────────

/** Settings every plan may change: light or dark. Colours only as one of the ready-made palettes. */
const FREE_TOKENS = new Set<string>(["colorMode"]);

export function isFreeStallToken(key: string): boolean {
  return FREE_TOKENS.has(key);
}

/** True when this section setting is Plus or Pro only. */
export function isPaidStallField(field: Pick<ThemeFieldDefinition, "key" | "type" | "isButtonColourField">): boolean {
  return (
    field.type === "color" ||
    Boolean(field.isButtonColourField) ||
    HEADING_FIELD_KEYS.has(field.key) ||
    (STALL_SECTION_BG_KEYS as readonly string[]).includes(field.key)
  );
}

function stripPaidFields(section: Values, def: ThemeSectionDefinition | undefined): Values {
  const out: Values = { ...section };
  delete out.sectionStyle;
  for (const key of STALL_SECTION_BG_KEYS) delete out[key];
  for (const field of def?.fields ?? []) {
    if (isPaidStallField(field)) delete out[field.key];
    else if (field.type === "repeater" && Array.isArray(out[field.key])) {
      const paid = (field.itemFields ?? []).filter(isPaidStallField).map((f) => f.key);
      if (paid.length === 0) continue;
      out[field.key] = (out[field.key] as unknown[]).map((item) => {
        if (!item || typeof item !== "object") return item;
        const copy = { ...(item as Values) };
        for (const key of paid) delete copy[key];
        return copy;
      });
    }
  }
  return out;
}

export interface StallConfigInput<S> {
  tokens: Values;
  sections: S;
  sectionOrder?: string[] | null;
}

/**
 * Keeps only what the stall's plan may change. The plan of the stall decides, not who is editing.
 * Anything removed falls back to the theme's own setting.
 */
export function applyStallPlanToConfig<S extends object>(
  themeDef: ThemeDefinition,
  input: StallConfigInput<S>,
  planName: string | null | undefined
): { tokens: Values; sections: S; sectionOrder: string[] | null; removed: boolean } {
  const limits = getStallPlanLimits(planName);
  const before = JSON.stringify([input.tokens, input.sections, input.sectionOrder ?? null]);
  let tokens = { ...input.tokens };
  const sections = { ...input.sections } as Record<string, Values>;
  let sectionOrder = input.sectionOrder ?? null;

  if (!limits.allowFullCustomisation) {
    const palette = findStallPalette(themeDef, tokens);
    const kept: Values = {};
    for (const key of Object.keys(tokens)) {
      if (FREE_TOKENS.has(key) || key === "buttonStyle" || (palette && (STALL_MAIN_COLOUR_KEYS as readonly string[]).includes(key))) {
        kept[key] = tokens[key];
      }
    }
    tokens = kept;
    for (const id of Object.keys(sections)) {
      sections[id] = stripPaidFields(
        sections[id] ?? {},
        themeDef.editableSections?.find((s) => s.id === id)
      );
    }
    sectionOrder = null;
  }
  // Button choices follow the plan on every tier: Basic keeps only its free presets, Plus drops
  // cat-style buttons, Pro keeps all. A style the plan does not allow is dropped, so the stall shows
  // the theme's own button (what it showed before these gates). The theme's own default is always
  // allowed, which matches the save check: same stall, same look, saved or not.
  if (
    typeof tokens.buttonStyle === "string" &&
    tokens.buttonStyle !== tokenDefault(themeDef, "buttonStyle") &&
    !(limits.allowedButtonStyles as readonly string[]).includes(tokens.buttonStyle)
  ) {
    delete tokens.buttonStyle;
  }
  if (typeof tokens.buttonPack === "string" && !(limits.allowedButtonPacks as readonly string[]).includes(tokens.buttonPack)) {
    delete tokens.buttonPack;
  }
  if (!limits.allowRemoveBranding && sections.footer && "hideBranding" in sections.footer) {
    const footer = { ...sections.footer };
    delete footer.hideBranding;
    sections.footer = footer;
  }
  const removed = JSON.stringify([tokens, sections, sectionOrder]) !== before;
  return { tokens, sections: sections as unknown as S, sectionOrder, removed };
}

// ─── Saved looks ("my presets") ─────────────────────────────────────────────

export const MAX_SAVED_STALL_LOOKS = 10;

export interface SavedStallLook {
  id: string;
  name: string;
  themeCode: string;
  tokens: Record<string, string>;
}

/** Cleans a list of saved looks from the database or a request. */
export function cleanSavedStallLooks(raw: unknown): SavedStallLook[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedStallLook[] = [];
  for (const entry of raw.slice(0, MAX_SAVED_STALL_LOOKS)) {
    if (!entry || typeof entry !== "object") continue;
    const { id, name, themeCode, tokens } = entry as Values;
    if (typeof id !== "string" || typeof name !== "string" || typeof themeCode !== "string") continue;
    if (!tokens || typeof tokens !== "object") continue;
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(tokens as Values).slice(0, 80)) {
      if (typeof value === "string" && value.length <= 500) clean[key] = value;
    }
    out.push({ id: id.slice(0, 64), name: name.trim().slice(0, 40) || "My look", themeCode: themeCode.slice(0, 64), tokens: clean });
  }
  return out;
}

export const STALL_LOOKS_SETUP_REQUIRED_NOTE =
  "Saved looks belong to the stall owner. You can see them here once this stall has booked setup.";

export type StallLooksLoadResult =
  | { kind: "ready"; looks: SavedStallLook[] }
  | { kind: "setup_required" }
  | { kind: "failed" };

/** Separates the expected admin setup-not-booked 403 from real loading failures. */
export function classifyStallLooksResponse(
  status: number,
  body: unknown
): StallLooksLoadResult {
  if (status >= 200 && status < 300) {
    const data = body as { store?: { branding?: { stallLooks?: unknown } } } | null | undefined;
    return { kind: "ready", looks: cleanSavedStallLooks(data?.store?.branding?.stallLooks) };
  }
  const error = (body as { error?: unknown } | null | undefined)?.error;
  if (status === 403 && error === STALL_SETUP_NOT_BOOKED_ERROR) {
    return { kind: "setup_required" };
  }
  return { kind: "failed" };
}
