/**
 * Button colours.
 *
 * Two layers, both optional, both "follow the theme until the owner says otherwise":
 *  1. Site-wide: four colour settings (Main button fill/text, Second button fill/text).
 *     When one is left on Auto it is not written to the page at all, so the button keeps
 *     the look the theme shipped with. They set --pc-btn-* / --pc-btn2-* on the theme frame.
 *  2. Per button: a button's text field gets a "Button colour" choice, "Use theme colours"
 *     (default) or "Custom" with its own fill and text colour. It sets the same variables
 *     on that one button, so two buttons in one section are independent.
 *
 * Hover colour is worked out from the fill here, in code, so no hover value is stored.
 * Nothing in this file is a theme colour: it only reads what the owner picked.
 */
import type { CSSProperties } from "react";
import type {
  ThemeButtonColourRef,
  ThemeButtonLook,
  ThemeFieldDefinition,
  ThemeSectionDefinition,
  ThemeDefinition,
  ThemeTokenDefinition,
} from "./types";

// ─── Site-wide tokens ───────────────────────────────────────────────────────

export const BUTTON_TOKEN_KEYS = ["buttonFill", "buttonText", "button2Fill", "button2Text"] as const;
export type ButtonTokenKey = (typeof BUTTON_TOKEN_KEYS)[number];

/**
 * The "Auto" value of each setting. It is only used to show "Auto (…)" in the editor and
 * to know when the owner has not chosen anything: a value equal to it is treated as unset.
 */
export const BUTTON_TOKEN_AUTO: Record<ButtonTokenKey, string> = {
  buttonFill: "var(--pc-accent)",
  buttonText: "var(--pc-accent-text)",
  button2Fill: "var(--pc-surface)",
  button2Text: "var(--pc-text)",
};

export const BUTTON_TOKENS: ThemeTokenDefinition[] = [
  {
    key: "buttonFill",
    label: "Main button fill",
    type: "color",
    defaultValue: BUTTON_TOKEN_AUTO.buttonFill,
    helpText: "Buttons in the page parts. Leave on Auto to keep the theme's own look.",
  },
  {
    key: "buttonText",
    label: "Main button text",
    type: "color",
    defaultValue: BUTTON_TOKEN_AUTO.buttonText,
  },
  {
    key: "button2Fill",
    label: "Second button fill",
    type: "color",
    defaultValue: BUTTON_TOKEN_AUTO.button2Fill,
    helpText: "Second-style buttons, if the theme has any. Leave on Auto to keep the theme's own look.",
  },
  {
    key: "button2Text",
    label: "Second button text",
    type: "color",
    defaultValue: BUTTON_TOKEN_AUTO.button2Text,
  },
];

/**
 * What each kind of button looks like on Auto, unless the theme says otherwise (theme.buttonLooks).
 * The shared sections only have main buttons (accent fill), so by default the second button
 * controls nothing and the editor says so.
 */
export const DEFAULT_BUTTON_LOOKS: Record<"main" | "second", ThemeButtonLook> = {
  main: {
    fill: "accent",
    text: "accentText",
    hint: "Buttons in the page sections. Some theme buttons keep their own colour.",
  },
  second: {
    fill: "surface",
    text: "text",
    hint: "This theme has no second-style buttons yet, so this changes nothing.",
  },
};

/** True when the theme says it has second-style buttons (it describes them in buttonLooks.second). */
export function themeHasSecondButtons(looks: ThemeDefinition["buttonLooks"] | undefined): boolean {
  return Boolean(looks?.second);
}

/** The look of one kind of button in a theme (theme override, else the default). */
export function buttonLookOf(
  looks: ThemeDefinition["buttonLooks"] | undefined,
  kind: "main" | "second"
): ThemeButtonLook {
  return { ...DEFAULT_BUTTON_LOOKS[kind], ...(looks?.[kind] ?? {}) };
}

function refHex(ref: ThemeButtonColourRef, tokens: Record<string, unknown>): string | undefined {
  if (ref === "transparent") return undefined;
  const v = ref === "surface" ? tokens.surface ?? tokens.background : tokens[ref];
  return typeof v === "string" && parseHex(v) ? v.trim() : undefined;
}

/**
 * The fill and text colour a button really has with nothing chosen, in the colours the theme
 * has right now. A "transparent" fill (outline) takes the page colour behind it.
 */
export function autoButtonColours(
  looks: ThemeDefinition["buttonLooks"] | undefined,
  kind: "main" | "second",
  tokens: Record<string, unknown>
): { fill?: string; text?: string } {
  const look = buttonLookOf(looks, kind);
  const fill = look.fill === "transparent" ? refHex("background", tokens) : refHex(look.fill, tokens);
  return { fill, text: refHex(look.text, tokens) };
}

/**
 * The pair a button really ends up with: the owner's pick for each half, else what the theme
 * uses on Auto. Used for the readability check, so one Custom half is judged against the real other half.
 */
export function effectiveButtonPair(
  looks: ThemeDefinition["buttonLooks"] | undefined,
  kind: "main" | "second",
  tokens: Record<string, unknown>
): { fill?: string; text?: string; custom: boolean } {
  const fillKey: ButtonTokenKey = kind === "main" ? "buttonFill" : "button2Fill";
  const textKey: ButtonTokenKey = kind === "main" ? "buttonText" : "button2Text";
  const ownFill = ownerButtonColour(tokens[fillKey], fillKey);
  const ownText = ownerButtonColour(tokens[textKey], textKey);
  const auto = autoButtonColours(looks, kind, tokens);
  return { fill: ownFill ?? auto.fill, text: ownText ?? auto.text, custom: Boolean(ownFill || ownText) };
}

export function isButtonToken(key: string): boolean {
  return (BUTTON_TOKEN_KEYS as readonly string[]).includes(key);
}

/** The saved value of a button setting, or undefined while it is on Auto. */
export function ownerButtonColour(raw: unknown, key: ButtonTokenKey): string | undefined {
  if (typeof raw !== "string") return undefined;
  const v = raw.trim();
  if (!v || v === BUTTON_TOKEN_AUTO[key]) return undefined;
  return v;
}

// ─── Colour maths (hex only: pickers write hex) ─────────────────────────────

export function parseHex(value: unknown): [number, number, number] | null {
  if (typeof value !== "string") return null;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(rgb: [number, number, number]): number {
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** WCAG contrast ratio of two hex colours, or null when either is not a plain hex. */
export function contrastRatio(a: unknown, b: unknown): number | null {
  const ra = parseHex(a);
  const rb = parseHex(b);
  if (!ra || !rb) return null;
  const la = relativeLuminance(ra);
  const lb = relativeLuminance(rb);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

export const MIN_BUTTON_CONTRAST = 4.5;

/** True when the pair is readable, or when it cannot be judged (not both hex). */
export function isReadablePair(fill: unknown, text: unknown): boolean {
  const ratio = contrastRatio(fill, text);
  return ratio === null || ratio >= MIN_BUTTON_CONTRAST;
}

export const LOW_CONTRAST_WARNING = "This text may be hard to read";

function toHex(rgb: [number, number, number]): string {
  return `#${rgb.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("")}`;
}

/** Slightly darker for a light fill, slightly lighter for a dark one. Not hex: returns undefined. */
export function hoverColour(fill: unknown): string | undefined {
  const rgb = parseHex(fill);
  if (!rgb) return undefined;
  const light = relativeLuminance(rgb) > 0.45;
  const target = light ? 0 : 255;
  const t = light ? 0.1 : 0.16;
  return toHex([rgb[0] + (target - rgb[0]) * t, rgb[1] + (target - rgb[1]) * t, rgb[2] + (target - rgb[2]) * t]);
}

// ─── Which variables a button uses ──────────────────────────────────────────

export type ButtonKind = "main" | "second";

const VARS: Record<ButtonKind, { bg: string; fg: string; hover: string }> = {
  main: { bg: "--pc-btn-bg", fg: "--pc-btn-fg", hover: "--pc-btn-bg-hover" },
  second: { bg: "--pc-btn2-bg", fg: "--pc-btn2-fg", hover: "--pc-btn2-bg-hover" },
};

/** CSS variables for the site-wide settings the owner has set. Empty while all are on Auto. */
export function siteButtonVars(values: Partial<Record<ButtonTokenKey, string | undefined>>): Record<string, string> {
  const out: Record<string, string> = {};
  const pairs: [ButtonKind, ButtonTokenKey, ButtonTokenKey][] = [
    ["main", "buttonFill", "buttonText"],
    ["second", "button2Fill", "button2Text"],
  ];
  for (const [kind, fillKey, textKey] of pairs) {
    const fill = ownerButtonColour(values[fillKey], fillKey);
    const text = ownerButtonColour(values[textKey], textKey);
    if (fill) {
      out[VARS[kind].bg] = fill;
      const h = hoverColour(fill);
      if (h) out[VARS[kind].hover] = h;
    }
    if (text) out[VARS[kind].fg] = text;
  }
  return out;
}

// ─── Per-button choice ──────────────────────────────────────────────────────

/** Field keys that belong to the button whose text field is `labelKey`. */
export function buttonColourKeys(labelKey: string) {
  return {
    mode: `${labelKey}Colour`,
    fill: `${labelKey}ColourFill`,
    text: `${labelKey}ColourText`,
  };
}

export interface ButtonColourChoice {
  custom: boolean;
  fill?: string;
  text?: string;
}

/** Reads one button's choice from section (or repeater item) data. Old data: not custom. */
export function readButtonColour(data: Record<string, unknown> | undefined | null, labelKey: string): ButtonColourChoice {
  const keys = buttonColourKeys(labelKey);
  if (!data || data[keys.mode] !== "custom") return { custom: false };
  const fill = typeof data[keys.fill] === "string" && parseHex(data[keys.fill]) ? String(data[keys.fill]).trim() : undefined;
  const text = typeof data[keys.text] === "string" && parseHex(data[keys.text]) ? String(data[keys.text]).trim() : undefined;
  return { custom: Boolean(fill || text), fill, text };
}

export interface ButtonColourLook {
  /** Colours the button has when nothing is set (its look today). */
  bg: string;
  fg: string;
}

/**
 * Class to add next to `style` from buttonColourStyle: it paints the fill, text and the worked-out hover colour.
 * The rule lives in components/themes/shared/editorial.css.
 */
export const BUTTON_COLOUR_CLASS = "pc-bc";

/**
 * Inline style for one button. Without any owner choice the result paints exactly the
 * fallback colours, so a store that never touched buttons looks as before.
 * Order of precedence: this button's own Custom choice, then the site-wide setting, then
 * the theme's own look.
 */
export function buttonColourStyle(
  data: Record<string, unknown> | undefined | null,
  labelKey: string,
  kind: ButtonKind,
  look: ButtonColourLook
): CSSProperties {
  const v = VARS[kind];
  const choice = readButtonColour(data, labelKey);
  const style: Record<string, string> = {};
  if (choice.custom) {
    if (choice.fill) {
      style[v.bg] = choice.fill;
      const h = hoverColour(choice.fill);
      if (h) style[v.hover] = h;
    }
    if (choice.text) style[v.fg] = choice.text;
  }
  style["--pc-bc-bg"] = `var(${v.bg}, ${look.bg})`;
  style["--pc-bc-hover"] = `var(${v.hover}, var(${v.bg}, ${look.bg}))`;
  style["--pc-bc-fg"] = `var(${v.fg}, ${look.fg})`;
  // The fill and text are painted by the .pc-bc rule (editorial.css) from these variables.
  return style as CSSProperties;
}

/** Props to spread on a button or link. */
export function buttonColourProps(
  data: Record<string, unknown> | undefined | null,
  labelKey: string,
  kind: ButtonKind,
  look: ButtonColourLook
): { className: string; style: CSSProperties } {
  return { className: BUTTON_COLOUR_CLASS, style: buttonColourStyle(data, labelKey, kind, look) };
}

/** Looks used by the shared sections. */
export const MAIN_LOOK: ButtonColourLook = { bg: "var(--pc-accent)", fg: "var(--pc-accent-text)" };
export const SECOND_LOOK: ButtonColourLook = { bg: "transparent", fg: "var(--pc-text)" };

// ─── Schema: companion fields ───────────────────────────────────────────────

/** Fields whose key marks them as the text of a button (label field). Opt-in by `buttonColour`. */
function companionFields(label: ThemeFieldDefinition): ThemeFieldDefinition[] {
  const k = buttonColourKeys(label.key);
  const group = label.group;
  const level = label.level;
  return [
    {
      key: k.mode,
      label: "Button colour",
      type: "select",
      defaultValue: "",
      options: [
        { value: "", label: "Use theme colours" },
        { value: "custom", label: "Custom" },
      ],
      isButtonColourField: true,
      ...(group ? { group } : {}),
      ...(level ? { level } : {}),
      ...(label.visibleWhen ? { visibleWhen: label.visibleWhen } : {}),
    },
    {
      key: k.fill,
      label: "Button fill",
      type: "color",
      defaultValue: "",
      isButtonColourField: true,
      ...(group ? { group } : {}),
      ...(level ? { level } : {}),
    },
    {
      key: k.text,
      label: "Button text",
      type: "color",
      defaultValue: "",
      isButtonColourField: true,
      ...(group ? { group } : {}),
      ...(level ? { level } : {}),
    },
  ];
}

function withCompanions(fields: ThemeFieldDefinition[]): ThemeFieldDefinition[] {
  const out: ThemeFieldDefinition[] = [];
  const existing = new Set(fields.map((f) => f.key));
  for (const f of fields) {
    const next: ThemeFieldDefinition = f.itemFields ? { ...f, itemFields: withCompanions(f.itemFields) } : f;
    out.push(next);
    if (f.buttonColour) {
      for (const c of companionFields(f)) if (!existing.has(c.key)) out.push(c);
    }
  }
  return out;
}

function withSection(section: ThemeSectionDefinition): ThemeSectionDefinition {
  return { ...section, fields: withCompanions(section.fields) };
}

/**
 * Adds the site-wide button settings and the per-button companion fields to a theme.
 * Run once for every theme by the generated registry, so each theme gets them the same way.
 */
export function withButtonColours(theme: ThemeDefinition): ThemeDefinition {
  if (!theme) return theme;
  const have = new Set((theme.editableTokens ?? []).map((t) => t.key));
  const hintOf = (key: string) =>
    key.startsWith("button2") ? buttonLookOf(theme.buttonLooks, "second").hint : buttonLookOf(theme.buttonLooks, "main").hint;
  const tokens = [
    ...(theme.editableTokens ?? []),
    ...BUTTON_TOKENS.filter((t) => !have.has(t.key)).map((t) => (t.helpText ? { ...t, helpText: hintOf(t.key) } : t)),
  ];
  return {
    ...theme,
    editableTokens: tokens,
    editableSections: theme.editableSections.map(withSection),
  };
}
