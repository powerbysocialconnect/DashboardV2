/**
 * PixeoCommerce Stalls — Social Networks & Seller Social Icon Config
 */

export type StallSocialShape = "circle" | "square" | "plain" | "outline";
export type StallSocialColourMode = "all" | "per";

export interface StallSocialNetwork {
  id: string;
  slug: string;
  name: string;
  svg_markup: string;
  url_pattern: string;
  enabled: boolean;
  sort_order: number;
}

export interface StallSocialItem {
  slug: string;
  handle: string;
  bgColor?: string;
  fgColor?: string;
  hidden?: boolean;
}

export interface StallSocialConfig {
  shape: StallSocialShape;
  colourMode: StallSocialColourMode;
  allBgColor?: string;
  allFgColor?: string;
  items: StallSocialItem[];
}

export const DEFAULT_STALL_SOCIAL_CONFIG: StallSocialConfig = {
  shape: "square",
  colourMode: "per",
  allBgColor: "#243AA6",
  allFgColor: "#FFFFFF",
  items: [],
};

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function sanitizeHex(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return HEX_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

/**
 * Build a safe external URL from a network's url_pattern and a seller's handle or URL.
 * Rejects javascript:, data:, or non-http(s) URLs.
 */
export function buildSocialProfileUrl(urlPattern: string, rawHandle: string): string | null {
  const trimmed = String(rawHandle || "").trim();
  if (!trimmed) return null;

  // If the seller pasted a full URL, allow http(s) directly
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.toString();
      }
    } catch {
      return null;
    }
    return null;
  }

  // Website pattern `{handle}` without protocol
  if (urlPattern.trim() === "{handle}") {
    const bare = trimmed.replace(/^\/+/, "");
    // Any other scheme (javascript:, data:, mailto:) or a sign-in style address is not a website link.
    if (/^[a-z][a-z0-9+.-]*:(?!\d{1,5}(?:\/|$))/i.test(bare) || /[\s@\\]/.test(bare)) return null;
    try {
      const parsed = new URL(`https://${bare}`);
      return parsed.protocol === "https:" && parsed.hostname.includes(".") ? parsed.toString() : null;
    } catch {
      return null;
    }
  }

  const cleanHandle = trimmed.replace(/^@+/, "").trim();
  if (!cleanHandle) return null;

  const built = urlPattern.replace("{handle}", encodeURIComponent(cleanHandle));
  try {
    const parsed = new URL(built);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

const SVG_TAGS = new Set([
  "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
]);
const SVG_ATTRS = new Set([
  "xmlns", "viewbox", "width", "height", "fill", "stroke", "stroke-width", "stroke-linecap",
  "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray", "fill-rule", "clip-rule", "opacity",
  "fill-opacity", "stroke-opacity", "transform", "d", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy",
  "r", "rx", "ry", "points", "aria-hidden", "role",
]);

/**
 * Cleans an admin-entered icon down to plain shapes. Works from an allow list, so scripts, event
 * handlers, links, styles, embedded pages and outside files can never get through.
 */
export function sanitizeSvgMarkup(svg: string): string {
  const raw = String(svg || "").trim();
  if (!/^<svg[\s>]/i.test(raw)) return "";
  let out = "";
  const tagRe = /<(\/?)([a-zA-Z][\w:-]*)((?:[^<>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  for (const [, closing, name, attrText, selfClosing] of raw.matchAll(tagRe)) {
    if (!SVG_TAGS.has(name.toLowerCase())) continue;
    if (closing) {
      out += `</${name}>`;
      continue;
    }
    let attrs = "";
    for (const [, key, dq, sq] of attrText.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      const value = dq ?? sq ?? "";
      if (!SVG_ATTRS.has(key.toLowerCase()) || /url\s*\(|javascript:|[<>"]/i.test(value)) continue;
      attrs += ` ${key}="${value}"`;
    }
    out += `<${name}${attrs}${selfClosing ? "/" : ""}>`;
  }
  return out.endsWith("</svg>") ? out : "";
}
