/**
 * Shared look settings for every part: part.look = { background, spaceAbove, spaceBelow }.
 * Only known keys are kept. An absent look means the part renders exactly as before.
 */
export interface PartLook {
  background?: string;
  spaceAbove?: string;
  spaceBelow?: string;
}

const SPACES = ["none", "s", "m", "l"] as const;
const BACKGROUNDS = ["none"] as const;

export function cleanLook(raw: unknown): PartLook | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const look: PartLook = {};
  if (typeof r.background === "string" && (BACKGROUNDS as readonly string[]).includes(r.background)) look.background = r.background;
  if (typeof r.spaceAbove === "string" && (SPACES as readonly string[]).includes(r.spaceAbove)) look.spaceAbove = r.spaceAbove;
  if (typeof r.spaceBelow === "string" && (SPACES as readonly string[]).includes(r.spaceBelow)) look.spaceBelow = r.spaceBelow;
  return Object.keys(look).length ? look : undefined;
}

/** Short, plain text from untrusted input. */
export function cleanText(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}
