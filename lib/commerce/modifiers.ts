/**
 * Product modifiers (non-SKU add-ons such as a monogram or gift wrap).
 * The client sends only { id, value }; labels and prices always come from the database row.
 */
import { roundMoney } from "./pricing";

export type ModifierKind = "text" | "textarea" | "checkbox" | "select";

export interface ModifierOption {
  label: string;
  price_delta?: number | null;
}

export interface ProductModifier {
  id: string;
  kind: ModifierKind;
  label: string;
  help_text?: string | null;
  required: boolean;
  max_length: number;
  price_delta: number;
  options: ModifierOption[];
  position?: number;
}

export interface ModifierInput {
  id: string;
  value: unknown;
}

export interface ModifierSelection {
  id: string;
  label: string;
  value: string;
  priceDelta: number;
}

export type ModifiersResult =
  | { ok: true; selections: ModifierSelection[]; total: number; key: string }
  | { ok: false; code: "MODIFIER_INVALID"; message: string };

/** Columns to select with a product so checkout can price modifiers. */
export const MODIFIER_SELECT = "product_modifiers(id, kind, label, help_text, required, max_length, price_delta, options, position)";

export const MAX_MODIFIER_INPUTS = 30;

// C0 controls except \n, plus DEL and C1 controls.
const CONTROL = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;

function cleanText(raw: string, multiline: boolean): string {
  let s = raw.replace(/\r\n?/g, "\n").replace(CONTROL, "");
  if (!multiline) s = s.replace(/\n+/g, " ");
  return s.trim();
}

export function modifierKey(selections: ModifierSelection[]): string {
  return selections.map((s) => `${s.id}=${encodeURIComponent(s.value)}`).join("&");
}

function invalid(message: string): ModifiersResult {
  return { ok: false, code: "MODIFIER_INVALID", message };
}

export function resolveModifiers(defs: ProductModifier[] | null | undefined, input: ModifierInput[] | null | undefined): ModifiersResult {
  const list = defs || [];
  const given = input || [];
  if (!Array.isArray(given) || given.length > MAX_MODIFIER_INPUTS) return invalid("Too many options were sent.");

  const byId = new Map(list.map((d) => [d.id, d]));
  const valueById = new Map<string, unknown>();
  for (const item of given) {
    if (!item || typeof item.id !== "string" || !byId.has(item.id)) return invalid("One of the chosen options is not available.");
    if (valueById.has(item.id)) return invalid("An option was sent twice.");
    valueById.set(item.id, item.value);
  }

  const ordered = [...list].sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || (a.id < b.id ? -1 : 1));
  const selections: ModifierSelection[] = [];

  for (const def of ordered) {
    const raw = valueById.get(def.id);
    let value: string | null = null;
    let delta = Number(def.price_delta) || 0;

    if (raw === undefined || raw === null) {
      value = null;
    } else if (def.kind === "checkbox") {
      if (typeof raw !== "boolean") return invalid(`${def.label}: choose yes or no.`);
      value = raw ? "Yes" : null;
    } else if (def.kind === "select") {
      if (typeof raw !== "string") return invalid(`${def.label}: choose one of the options.`);
      const opt = (def.options || []).find((o) => o.label === raw);
      if (!opt) return invalid(`${def.label}: choose one of the options.`);
      value = opt.label;
      if (opt.price_delta !== undefined && opt.price_delta !== null) delta = Number(opt.price_delta) || 0;
    } else {
      if (typeof raw !== "string") return invalid(`${def.label}: enter text.`);
      const text = cleanText(raw, def.kind === "textarea");
      if ([...text].length > def.max_length) return invalid(`${def.label}: use ${def.max_length} characters or fewer.`);
      value = text || null;
    }

    if (value === null) {
      if (def.required) return invalid(`${def.label} is required.`);
      continue;
    }
    selections.push({ id: def.id, label: def.label, value, priceDelta: roundMoney(Math.max(0, delta)) });
  }

  const total = roundMoney(selections.reduce((sum, s) => sum + s.priceDelta, 0));
  return { ok: true, selections, total, key: modifierKey(selections) };
}

/** Stripe metadata values are capped at 500 characters, so the JSON is split across keys. */
const META_PREFIX = "supabase_modifiers_";
const META_CHUNK = 500;
const META_MAX_KEYS = 20;

export function encodeModifiersMetadata(selections: ModifierSelection[]): Record<string, string> {
  if (!selections.length) return {};
  const json = JSON.stringify(selections.map((s) => ({ id: s.id, label: s.label, value: s.value, priceDelta: s.priceDelta })));
  const out: Record<string, string> = {};
  for (let i = 0, k = 0; i < json.length && k < META_MAX_KEYS; i += META_CHUNK, k++) {
    out[`${META_PREFIX}${k}`] = json.slice(i, i + META_CHUNK);
  }
  return out;
}

export function decodeModifiersMetadata(metadata: Record<string, string> | null | undefined): ModifierSelection[] {
  if (!metadata) return [];
  let json = "";
  for (let k = 0; k < META_MAX_KEYS; k++) {
    const part = metadata[`${META_PREFIX}${k}`];
    if (typeof part !== "string") break;
    json += part;
  }
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s.id === "string" && typeof s.value === "string")
      .map((s) => ({ id: s.id, label: String(s.label ?? ""), value: s.value, priceDelta: Number(s.priceDelta) || 0 }));
  } catch {
    return [];
  }
}

/** Short shopper-facing summary, e.g. "Monogram: ABC · Gift wrap: Yes". */
export function describeModifiers(selections: ModifierSelection[]): string {
  return selections.map((s) => `${s.label}: ${s.value}`).join(" · ");
}
