/**
 * Pure renderers for the four transactional emails (HTML + plain text).
 * No I/O and no imports, so it can be unit tested with node --experimental-strip-types.
 * Layout is a port of the design template: presentation tables, inline styles,
 * 600px shell, VML buttons for classic Outlook, prefers-color-scheme dark styles.
 */

export const PIXEO_SITE_URL = "https://www.pixeocommerce.com";
// The mark used in the header and footer of www.pixeocommerce.com (square, transparent padding).
export const PIXEO_LOGO_URL = `${PIXEO_SITE_URL}/PixeoLogo.png`;
export const PIXEO_HELP_URL = `${PIXEO_SITE_URL}/contact`;

export interface EmailStoreBrand {
  name: string;
  logoUrl?: string | null;
  accent?: string | null;
  helpEmail?: string | null;
  storefrontUrl?: string | null;
  policies?: { label: string; url: string }[];
  /** "Powered by PixeoCommerce" footer. On unless a plan flag turns it off later. */
  showPlatformBadge?: boolean;
  /** True for PixeoCommerce Stalls so shared email labels say "stall" instead of "store"/"shop". */
  isStall?: boolean;
  /** True for website-mode sites so shared email labels say "website" instead of "store". */
  isWebsite?: boolean;
}

export interface EmailItem {
  name: string;
  variant?: string | null;
  quantity: number;
  lineTotal: number;
  imageUrl?: string | null;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

// ─── Escaping and validation ────────────────────────────────────────────────

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const e = escapeHtml;

export function safeUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export function safeEmail(value?: string | null): string | null {
  const email = value?.trim();
  return email && /^[^\s@<>"'(),;:?&]+@[^\s@<>"'(),;:?&]+\.[^\s@<>"'(),;:?&]+$/.test(email)
    ? email
    : null;
}

/**
 * Store logos for email clients: public HTTPS only, SVG excluded.
 * PNG/JPG pass straight through; Supabase Storage WebP/other raster URLs are
 * rewritten to the render endpoint without a `format` param (Supabase rejects
 * `format=png`/`jpg`/`jpeg` with HTTP 400 and automatically serves JPEG when
 * clients omit `Accept: image/webp`, e.g. classic Outlook, or WebP otherwise).
 */
export function safeLogoUrl(value?: string | null): string | null {
  const raw = safeUrl(value);
  if (!raw || !raw.startsWith("https:")) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  const pathname = parsed.pathname;
  if (/\.svg$/i.test(pathname)) return null;
  if (/\.(png|jpe?g)$/i.test(pathname)) return raw;
  const supaMatch = /^\/storage\/v1\/object\/public\/(.+)$/.exec(pathname);
  if (supaMatch && /\.supabase\.co$/i.test(parsed.hostname)) {
    const out = new URL(`/storage/v1/render/image/public/${supaMatch[1]}`, parsed.origin);
    out.searchParams.set("width", "160");
    out.searchParams.set("height", "160");
    out.searchParams.set("resize", "contain");
    return out.href;
  }
  if (/^\/storage\/v1\/render\/image\/public\//.test(pathname) && /\.supabase\.co$/i.test(parsed.hostname)) {
    return raw;
  }
  return null;
}

function safeImageUrl(value?: string | null): string | null {
  const url = safeUrl(value);
  if (!url || !url.startsWith("https:")) return null;
  return /\.svg$/i.test(new URL(url).pathname) ? null : url;
}

export function formatMoney(amount: number, currency: string): string {
  const code = (currency || "GBP").toUpperCase();
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency: code }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}

export function shortOrderNumber(orderId: string): string {
  return `#${orderId.slice(0, 8).toUpperCase()}`;
}

export function formatDate(value: string | Date | null | undefined, short = false): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: short ? "short" : "long",
    ...(short ? {} : { year: "numeric" }),
    timeZone: "Europe/London",
  }).format(date);
}

export interface AddressInput {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
}

/** Returns display lines, or null when there is no street address to show. */
export function addressLines(name: string | null | undefined, address?: AddressInput | null): string[] | null {
  if (!address?.line1) return null;
  let country = address.country || "";
  if (/^[A-Z]{2}$/.test(country)) {
    country = new Intl.DisplayNames(["en-GB"], { type: "region" }).of(country) || country;
  }
  return [
    name,
    address.line1,
    address.line2,
    [address.city, address.state, address.postal_code].filter(Boolean).join(", "),
    country,
  ].filter((line): line is string => Boolean(line));
}

// ─── Colour ─────────────────────────────────────────────────────────────────

type Rgb = [number, number, number];

function parseHex(value?: string | null): Rgb | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value?.trim() || "");
  if (!match) return null;
  const hex = match[1].length === 3 ? match[1].replace(/./g, "$&$&") : match[1];
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

const toHex = (rgb: Rgb) => `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`.toUpperCase();

const mix = (from: Rgb, to: Rgb, amount: number) =>
  from.map((c, i) => Math.round(c + (to[i] - c) * amount)) as Rgb;

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(parseHex(a)!), luminance(parseHex(b)!)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function shiftUntil(start: Rgb, toward: Rgb, against: string, ratio: number): Rgb {
  let color = start;
  for (let i = 0; i < 20 && contrastRatio(toHex(color), against) < ratio; i++) {
    color = mix(color, toward, 0.12);
  }
  return color;
}

export interface EmailPalette {
  tint: string;
  accent: string;
  action: string;
  darkAccent: string;
}

const NEUTRAL: EmailPalette = { tint: "#EDECE8", accent: "#32343B", action: "#32343B", darkAccent: "#F3F1EC" };

export function buildPalette(accent?: string | null): EmailPalette {
  const rgb = parseHex(accent);
  // Unset, unparsable or near-white accents carry no usable colour.
  if (!rgb || luminance(rgb) > 0.85) return NEUTRAL;
  const black: Rgb = [0, 0, 0];
  const white: Rgb = [255, 255, 255];
  const tint = toHex(mix(rgb, white, 0.89));
  return {
    tint,
    accent: toHex(shiftUntil(rgb, black, tint, 3)),
    action: toHex(shiftUntil(mix(rgb, black, 0.35), black, "#FFFFFF", 4.5)),
    // Black and grey accents turn into a disabled-looking grey; use the light neutral instead.
    darkAccent:
      Math.max(...rgb) - Math.min(...rgb) < 20
        ? NEUTRAL.darkAccent
        : toHex(shiftUntil(mix(rgb, white, 0.5), white, "#292C2F", 4.5)),
  };
}

// ─── HTML building blocks ───────────────────────────────────────────────────

const FONT = "Arial,Helvetica,sans-serif";
const MUTED = `class="muted" style="color:#625F5B;`;

const table = (rows: string, attrs = "") =>
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"${attrs}>${rows}</table>`;

const heading = (title: string) => `<h2 style="margin:0 0 6px;font:700 20px/26px ${FONT};">${e(title)}</h2>`;
const sub = (title: string) => `<h3 style="margin:0 0 4px;font:700 14px/20px ${FONT};">${e(title)}</h3>`;
const textLink = (label: string, url: string) =>
  `<a class="text-link" style="color:#32343B;text-decoration:underline;overflow-wrap:anywhere;" href="${e(url)}">${e(label)}</a>`;

function button(palette: EmailPalette, label: string, url: string, width = 204): string {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="display:inline-table;vertical-align:middle"><tr><td align="center">` +
    `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${e(url)}" style="height:48px;v-text-anchor:middle;width:${width}px;" arcsize="50%" stroke="f" fillcolor="${palette.action}"><w:anchorlock/><center style="font-family:Arial,sans-serif;font-size:15px;font-weight:bold;color:#FFFFFF;">${e(label)}</center></v:roundrect><![endif]-->` +
    `<!--[if !mso]><!--><a class="action" href="${e(url)}" style="background-color:${palette.action};color:#FFFFFF;display:inline-block;border-radius:28px;width:${width}px;text-align:center;font:700 15px/48px ${FONT};text-decoration:none;">${e(label)}</a><!--<![endif]-->` +
    `</td></tr></table>`;
}

function storeMark(brand: EmailStoreBrand, palette: EmailPalette, compact: boolean): string {
  const logo = safeLogoUrl(brand.logoUrl);
  if (logo) {
    const size = compact ? 40 : 56;
    const pad = compact ? 6 : 8;
    const inner = size - pad * 2 - 2;
    const align = compact ? "left" : "center";
    const margin = compact ? "0" : "0 auto";
    return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="${align}" style="margin:${margin};border-collapse:separate;"><tr>` +
      `<td width="${size}" height="${size}" align="center" valign="middle" bgcolor="#FFFFFF" style="width:${size}px;height:${size}px;padding:${pad}px;box-sizing:border-box;background-color:#FFFFFF;border:1px solid #E3E0DA;border-radius:50%;text-align:center;vertical-align:middle;">` +
      `<img src="${e(logo)}" alt="${e(brand.name)}" width="${inner}" height="${inner}" style="display:block;margin:0 auto;width:${inner}px;height:${inner}px;max-width:${inner}px;max-height:${inner}px;object-fit:contain;border:0;color:#202020;">` +
      `</td></tr></table>`;
  }
  return `<span class="wordmark" style="color:${palette.action};font:700 ${compact ? "17px" : "22px"}/1.3 ${FONT};">${e(brand.name)}</span>`;
}

/** Decorative: the name is always written beside or below it, so it survives blocked images. */
function pixeoLogo(size: number): string {
  return `<img src="${PIXEO_LOGO_URL}" alt="" width="${size}" height="${size}" style="display:inline-block;vertical-align:middle;width:${size}px;height:${size}px;border:0;margin:0 ${-Math.round(size / 6)}px;">`;
}

function tracker(palette: EmailPalette, steps: [string, string | null][], current: number): string {
  const cells = steps
    .map(([label, detail], i) => {
      const on = i < current;
      const color = on ? palette.accent : "#DCDAD6";
      return `<td valign="top" align="center" width="33%" style="padding:0 3px">` +
        table(`<tr><td height="4" class="${on ? "progress-on" : "progress-off"}" bgcolor="${color}" style="height:4px;font-size:0;line-height:0;background-color:${color};">&nbsp;</td></tr>`) +
        `<div style="font:700 13px/18px ${FONT};margin-top:10px;">${e(label)}</div>` +
        (detail ? `<div ${MUTED}font:400 12px/17px ${FONT};margin-top:2px;">${e(detail)}</div>` : "") +
        `</td>`;
    })
    .join("");
  return `<div style="margin:23px 0 0;">${table(`<tr>${cells}</tr>`)}</div>`;
}

function itemRows(items: EmailItem[], currency: string, palette: EmailPalette): string {
  const rows = items
    .map((item) => {
      const image = safeImageUrl(item.imageUrl);
      return `<tr>` +
        (image
          ? `<td width="66" valign="top" class="line" style="padding:12px 10px 12px 0;border-bottom:1px solid #E3E0DA;"><img width="56" height="56" src="${e(image)}" alt="" style="display:block;border-radius:6px;object-fit:cover;background-color:${palette.tint};"></td>`
          : "") +
        `<td${image ? "" : ' colspan="2"'} valign="middle" class="line" style="padding:12px 8px 12px 0;border-bottom:1px solid #E3E0DA;word-break:break-word;"><strong style="font-size:15px;">${e(item.name)}</strong><br><span ${MUTED}font-size:13px;">${item.variant ? `${e(item.variant)} · ` : ""}Qty ${item.quantity}</span></td>` +
        `<td align="right" valign="middle" class="line" style="padding:12px 0;border-bottom:1px solid #E3E0DA;font:700 15px/20px ${FONT};white-space:nowrap;">${e(formatMoney(item.lineTotal, currency))}</td></tr>`;
    })
    .join("");
  return rows ? table(rows, ' style="border-collapse:collapse"') : "";
}

const itemText = (items: EmailItem[], currency: string) =>
  items.map(
    (item) =>
      `- ${item.name}${item.variant ? ` (${item.variant})` : ""} x${item.quantity}: ${formatMoney(item.lineTotal, currency)}`
  );

function totalBlock(palette: EmailPalette, total: string): string {
  return table(
    `<tr><td class="tint" bgcolor="${palette.tint}" style="background-color:${palette.tint};border-radius:8px;padding:13px 16px;">` +
      table(`<tr><td style="font-weight:bold;">Total</td><td align="right" style="font:700 26px/32px ${FONT};">${e(total)}</td></tr>`) +
      `</td></tr>`
  );
}

function card(content: string, marginTop = 0): string {
  return table(
    `<tr><td class="card" bgcolor="#FFFFFF" style="padding:20px;background-color:#FFFFFF;border:1px solid #E3E0DA;border-radius:10px;">${content}</td></tr>`,
    marginTop ? ` style="margin-top:${marginTop}px;"` : ""
  );
}

function columns(left: string, right: string): string {
  if (!left || !right) return `<div style="margin:14px 0 16px;">${left || right}</div>`;
  return table(
    `<tr><td class="stack" width="50%" valign="top" style="padding-right:15px;font-size:13px;line-height:19px;">${left}</td><td class="stack stack-follow" width="50%" valign="top" style="padding-left:8px;font-size:13px;line-height:19px;">${right}</td></tr>`,
    ' style="margin:14px 0 16px;"'
  );
}

/**
 * Prevents Gmail and Apple Mail from turning street addresses/postcodes into blue links
 * while preserving readable text and dark-mode contrast.
 */
function addressLinesHtml(values: string[]): string {
  const breakAutoLink = (raw: string) =>
    e(raw.replace(/(\d)(?=[A-Za-z])/g, "$1\u200c"));
  return `<span class="addr-line" style="color:#202020;text-decoration:none;">${values.map(breakAutoLink).join("<br>")}</span>`;
}

const NAME_TITLES = new Set(["mr", "mrs", "ms", "miss", "dr", "mx"]);

/**
 * Extracts a friendly first name for email greetings.
 * Skips leading titles (Mr, Mrs, Ms, Miss, Dr, Mx, any case/period) and title-cases the name.
 */
export function greetingFirstName(customerName?: string | null): string | null {
  if (!customerName) return null;
  const parts = customerName.trim().split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < parts.length) {
    const bare = parts[i].toLowerCase().replace(/\.+$/, "");
    if (!NAME_TITLES.has(bare)) break;
    i += 1;
  }
  const word = parts[i];
  if (!word) return null;
  const clean = word.replace(/^[,.\s]+|[,.\s]+$/g, "");
  if (!clean) return null;
  return clean
    .split("-")
    .map((seg) => (seg ? seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase() : ""))
    .join("-");
}

function shopCard(brand: EmailStoreBrand, palette: EmailPalette, fallbackHelpUrl?: string | null): string {
  const help = safeEmail(brand.helpEmail);
  const helpActionUrl = help ? `mailto:${help}` : brand.isStall ? safeUrl(fallbackHelpUrl) || safeUrl(brand.storefrontUrl) : null;
  const identity =
    `<div class="wordmark" style="color:${palette.action};font:700 17px/1.3 ${FONT};">${e(brand.name)}</div>` +
    (help ? `<div style="font-size:13px;">${textLink(help, `mailto:${help}`)}</div>` : "");
  return card(
    heading(brand.isStall ? "Stall information" : brand.isWebsite ? "Website information" : "Shop information") +
      table(
        `<tr><td class="stack" valign="middle" style="padding-right:10px;">${identity}</td>` +
          (helpActionUrl
            ? `<td class="stack stack-follow shop-button" align="right" valign="middle">${button(palette, "Help with order", helpActionUrl, 164)}</td>`
            : "") +
          `</tr>`
      ),
    12
  );
}

function storeFooter(brand: EmailStoreBrand): string {
  const policies = (brand.policies || [])
    .map((p) => ({ label: p.label, url: safeUrl(p.url) }))
    .filter((p): p is { label: string; url: string } => Boolean(p.url))
    .map((p) => textLink(p.label, p.url))
    .join(" &nbsp;·&nbsp; ");
  const badge =
    brand.showPlatformBadge === false
      ? ""
      : `<div style="margin-top:8px;"><a class="muted" href="${PIXEO_SITE_URL}" style="color:#625F5B;text-decoration:none;">Powered by ${pixeoLogo(48)} <span style="vertical-align:middle;">PixeoCommerce</span></a></div>`;
  return policies + badge;
}

function storeFooterText(brand: EmailStoreBrand): string[] {
  const help = safeEmail(brand.helpEmail);
  return [
    "",
    brand.name,
    ...(help ? [`Help with your order: ${help}`] : []),
    ...(brand.policies || []).map((p) => `${p.label}: ${p.url}`),
    ...(brand.showPlatformBadge === false ? [] : [`Powered by PixeoCommerce: ${PIXEO_SITE_URL}`]),
  ];
}

function shell(opts: {
  palette: EmailPalette;
  subject: string;
  preheader: string;
  header: string;
  headline: string;
  intro: string;
  steps?: string;
  cta?: { label: string; url: string } | null;
  body: string;
  footer: string;
}): string {
  const { palette: p } = opts;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${e(opts.subject)}</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
u + #body a{color:inherit!important;text-decoration:none!important}
@media(max-width:520px){
.outer{padding:12px 8px!important}.gutter{padding-left:14px!important;padding-right:14px!important}.hero{padding:25px 16px 24px!important}.hero-title{font-size:28px!important;line-height:33px!important}.card{padding:16px!important}
.stack{display:block!important;width:auto!important;padding:0!important}.stack-follow{padding-top:14px!important}.shop-button{text-align:left!important}
}
@media(prefers-color-scheme:dark){
.canvas{background-color:#101112!important}.shell,.card{background-color:#1C1E21!important;color:#F3F1EC!important;border-color:#404247!important}.hero{background-color:#23262A!important;border-bottom-color:#34373C!important}.tint{background-color:#292C2F!important;color:#F3F1EC!important}.line,.card{border-color:#404247!important}.muted{color:#C3C1BA!important}.addr-line{color:#F3F1EC!important;text-decoration:none!important}.text-link{color:#F3F1EC!important}.wordmark{color:${p.darkAccent}!important}.progress-on{background-color:${p.darkAccent}!important}.progress-off{background-color:#54575B!important}.action{background-color:${p.darkAccent}!important;color:#17191B!important}
}
[data-ogsb] .canvas{background-color:#101112!important}[data-ogsb] .shell,[data-ogsb] .card{background-color:#1C1E21!important;border-color:#404247!important}[data-ogsb] .hero{background-color:#23262A!important;border-bottom-color:#34373C!important}[data-ogsb] .tint{background-color:#292C2F!important}[data-ogsc] .shell,[data-ogsc] .card,[data-ogsc] .addr-line,[data-ogsc] .text-link{color:#F3F1EC!important}[data-ogsc] .muted{color:#C3C1BA!important}
</style></head>
<body id="body" class="canvas" bgcolor="#EEEDE9" style="margin:0;padding:0;background-color:#EEEDE9;">
<div aria-hidden="true" style="display:none;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${e(opts.preheader)}</div>
<table role="presentation" class="canvas" bgcolor="#EEEDE9" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#EEEDE9;"><tr><td class="outer" align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="shell" bgcolor="#FDFCF9" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#FDFCF9;color:#202020;font:400 15px/22px ${FONT};border:1px solid #E3E0DA;border-radius:14px;border-collapse:separate;overflow:hidden;">
<tr><td class="hero" align="center" bgcolor="#FFFDF9" style="padding:32px 36px 30px;background-color:#FFFDF9;border-bottom:1px solid #ECEAE4;">
${opts.header}
<h1 class="hero-title" style="margin:20px 0 7px;font:700 34px/40px ${FONT};letter-spacing:-0.65px;">${e(opts.headline)}</h1>
<p ${MUTED}margin:0;font:400 15px/22px ${FONT};">${e(opts.intro)}</p>
${opts.steps || ""}
${opts.cta ? `<div style="margin:22px 0 0;">${button(p, opts.cta.label, opts.cta.url)}</div>` : ""}
</td></tr>
<tr><td class="gutter" style="padding:20px 24px 0;">
${opts.body}
</td></tr>
<tr><td class="muted gutter" align="center" style="padding:20px 24px 24px;color:#625F5B;font:400 12px/19px ${FONT};">
${opts.footer}
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

function storeHeader(brand: EmailStoreBrand, palette: EmailPalette): string {
  const named = safeLogoUrl(brand.logoUrl)
    ? `<div class="wordmark" style="margin-top:6px;font-weight:700;color:${palette.action};">${e(brand.name)}</div>`
    : "";
  return storeMark(brand, palette, false) + named;
}

const orderMeta = (number: string, date: string | null) =>
  `<div ${MUTED}font-size:13px;"><strong>${e(number)}</strong>${date ? ` · ${e(date)}` : ""}</div>`;

const visitStore = (brand: EmailStoreBrand) => {
  const url = safeUrl(brand.storefrontUrl);
  return url ? { label: brand.isStall ? "Visit stall" : brand.isWebsite ? "View website" : "Visit store", url } : null;
};

const textBody = (parts: (string | null | false | undefined)[]) =>
  parts.filter((part): part is string => typeof part === "string").join("\n");

// ─── 1. Shopper order confirmation ──────────────────────────────────────────

export interface ConfirmationInput {
  brand: EmailStoreBrand;
  orderNumber: string;
  orderedAt?: string | null;
  customerName?: string | null;
  currency: string;
  items: EmailItem[];
  subtotal?: number | null;
  shippingCost?: number | null;
  discountAmount?: number | null;
  buyerProtectionFee?: number | null;
  tax?: number | null;
  total: number;
  shippingAddress?: string[] | null;
  billingAddress?: string[] | null;
  payment?: string | null;
  estimate?: string | null;
  statusUrl?: string | null;
  digitalNotice?: string | null;
}

export function moneyRows(input: ConfirmationInput): [string, string][] {
  const money = (value: number) => formatMoney(value, input.currency);
  const rows: [string, string][] = [];
  const shipping = input.shippingCost ?? 0;
  const discount = input.discountAmount ?? 0;
  const bp = input.buyerProtectionFee ?? 0;
  const tax = input.tax ?? 0;
  if (input.subtotal != null) rows.push(["Subtotal", money(input.subtotal)]);
  if (discount > 0) rows.push(["Discount", `−${money(discount)}`]);
  if (input.shippingCost != null && (shipping > 0 || input.shippingAddress)) {
    rows.push(["Delivery", shipping > 0 ? money(shipping) : "Free"]);
  }
  if (bp > 0) rows.push(["Buyer Protection", money(bp)]);
  if (tax > 0) {
    const included =
      input.subtotal != null && Math.abs(input.subtotal + shipping + bp - discount - input.total) < 0.005;
    rows.push([included ? "VAT included" : "VAT", money(tax)]);
  }
  return rows;
}

export function renderOrderConfirmation(input: ConfirmationInput): RenderedEmail {
  const { brand, orderNumber } = input;
  const palette = buildPalette(brand.accent);
  const firstName = greetingFirstName(input.customerName);
  const subject = `Order ${orderNumber} confirmed · ${brand.name}`;
  const intro = `${brand.name} will start on it right away. Thanks for your order${firstName ? `, ${firstName}` : ""}!`;
  const estimate = input.estimate ? `Expected delivery ${input.estimate}` : null;
  const statusUrl = safeUrl(input.statusUrl);
  const cta = statusUrl ? { label: "View order status", url: statusUrl } : visitStore(brand);
  const total = formatMoney(input.total, input.currency);
  const rows = moneyRows(input);
  const shipping = input.shippingAddress;
  const billing = input.billingAddress;
  const sameBilling = Boolean(shipping && billing && shipping.join("\n") === billing.join("\n"));

  const addresses = [
    shipping ? sub("Shipping address") + addressLinesHtml(shipping) : "",
    billing
      ? `<div style="margin-top:${shipping ? 10 : 0}px;">${sub("Billing address")}${sameBilling ? "Same as shipping" : addressLinesHtml(billing)}</div>`
      : "",
  ].join("");
  const money = [
    input.payment ? `${sub("Payment method")}<div style="margin-bottom:7px;">${e(input.payment)}</div>` : "",
    rows.length
      ? table(
          rows
            .map(
              ([label, value]) =>
                `<tr><td ${MUTED}padding:2px 6px 2px 0;font-size:13px;">${e(label)}</td><td align="right" style="padding:2px 0;font-size:13px;white-space:nowrap;">${e(value)}</td></tr>`
            )
            .join("")
        )
      : "",
  ].join("");

  const html = shell({
    palette,
    subject,
    preheader: "Your receipt and delivery details are inside.",
    header: storeHeader(brand, palette),
    headline: "Your order is confirmed",
    intro,
    steps: tracker(
      palette,
      [
        ["Ordered", formatDate(input.orderedAt, true)],
        ["Ready to ship", null],
        ["Delivered", estimate],
      ],
      1
    ),
    cta,
    body:
      card(
        heading("Order details") +
          orderMeta(orderNumber, formatDate(input.orderedAt)) +
          itemRows(input.items, input.currency, palette) +
          (input.digitalNotice
            ? `<div style="margin:14px 0 0;padding:12px 14px;border-radius:8px;background-color:${palette.tint};font-size:13px;line-height:19px;"><strong>Digital downloads:</strong> ${e(input.digitalNotice)}</div>`
            : "") +
          (addresses || money ? columns(addresses, money) : `<div style="height:14px;"></div>`) +
          totalBlock(palette, total)
      ) + shopCard(brand, palette, statusUrl),
    footer: storeFooter(brand),
  });

  const text = textBody([
    "Your order is confirmed",
    intro,
    "",
    `Order ${orderNumber}${input.orderedAt ? `, ${formatDate(input.orderedAt)}` : ""}`,
    estimate,
    "",
    ...itemText(input.items, input.currency),
    input.digitalNotice && `\nDigital downloads: ${input.digitalNotice}`,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    `Total: ${total}`,
    input.payment && `Payment method: ${input.payment}`,
    shipping && `\nShipping address:\n${shipping.join("\n")}`,
    billing && `\nBilling address:\n${sameBilling ? "Same as shipping" : billing.join("\n")}`,
    cta && `\n${cta.label}: ${cta.url}`,
    ...storeFooterText(brand),
  ]);

  return { subject, html, text };
}

// ─── 2. Merchant new-order alert ────────────────────────────────────────────

export interface MerchantAlertInput {
  brand: EmailStoreBrand;
  orderNumber: string;
  orderedAt?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  currency: string;
  items: EmailItem[];
  deliveryMethod?: string | null;
  /** Shopper's cart note, plain text (escaped here). */
  customerNote?: string | null;
  total: number;
  dashboardUrl: string;
}

export function renderMerchantAlert(input: MerchantAlertInput): RenderedEmail {
  const { brand, orderNumber } = input;
  const palette = buildPalette(brand.accent);
  const subject = `New order ${orderNumber} · ${brand.name}`;
  const intro = `${orderNumber} is ready to review in your ${input.brand.isStall ? "stall" : input.brand.isWebsite ? "website" : "store"} dashboard.`;
  const total = formatMoney(input.total, input.currency);
  const email = safeEmail(input.customerEmail);
  const dashboard = safeUrl(input.dashboardUrl);

  const html = shell({
    palette,
    subject,
    preheader: "Review the items and delivery method in your dashboard.",
    header: storeHeader(brand, palette),
    headline: "You have a new order",
    intro,
    cta: dashboard ? { label: "Open in dashboard", url: dashboard } : null,
    body: card(
      heading("Order summary") +
        orderMeta(orderNumber, formatDate(input.orderedAt)) +
        `<div style="margin-top:13px;">${sub("Customer")}${e(input.customerName || "Guest")}${email ? `<br>${textLink(email, `mailto:${email}`)}` : ""}</div>` +
        itemRows(input.items, input.currency, palette) +
        (input.deliveryMethod
          ? `<div style="margin:14px 0;">${sub("Delivery method")}${e(input.deliveryMethod)}</div>`
          : `<div style="height:14px;"></div>`) +
        (input.customerNote
          ? `<div style="margin:0 0 14px;">${sub("Order note")}<span style="white-space:pre-line;word-break:break-word;">${e(input.customerNote)}</span></div>`
          : "") +
        totalBlock(palette, total)
    ),
    footer: storeFooter(brand),
  });

  const text = textBody([
    "You have a new order",
    intro,
    "",
    `Order ${orderNumber}${input.orderedAt ? `, ${formatDate(input.orderedAt)}` : ""}`,
    `Customer: ${input.customerName || "Guest"}${email ? ` (${email})` : ""}`,
    "",
    ...itemText(input.items, input.currency),
    "",
    input.deliveryMethod && `Delivery method: ${input.deliveryMethod}`,
    input.customerNote && `Order note: ${input.customerNote}`,
    `Total: ${total}`,
    dashboard && `\nOpen in dashboard: ${dashboard}`,
    ...(brand.showPlatformBadge === false ? [] : ["", `Powered by PixeoCommerce: ${PIXEO_SITE_URL}`]),
  ]);

  return { subject, html, text };
}

// ─── 3. Shipped / dispatched ────────────────────────────────────────────────

export interface ShippedInput {
  brand: EmailStoreBrand;
  orderNumber: string;
  orderedAt?: string | null;
  shippedAt?: string | null;
  currency: string;
  items: EmailItem[];
  shippingAddress?: string[] | null;
  carrier?: string | null;
  deliveryMethod?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  estimate?: string | null;
  statusUrl?: string | null;
}

export function renderShipped(input: ShippedInput): RenderedEmail {
  const { brand, orderNumber } = input;
  const palette = buildPalette(brand.accent);
  const subject = `Order ${orderNumber} has shipped · ${brand.name}`;
  const intro = `${brand.name} has dispatched order ${orderNumber}.`;
  const estimate = input.estimate ? `Expected delivery ${input.estimate}` : null;
  const trackingUrl = safeUrl(input.trackingUrl);
  const statusUrl = safeUrl(input.statusUrl);
  const cta = trackingUrl
    ? { label: "Track your parcel", url: trackingUrl }
    : statusUrl
    ? { label: "View order status", url: statusUrl }
    : visitStore(brand);
  const secondaryOrderLink = Boolean(brand.isStall && trackingUrl && statusUrl);
  const number = input.trackingNumber?.trim() || null;
  const method = [input.carrier, input.deliveryMethod].filter(Boolean).join(" · ");
  const dispatched = formatDate(input.shippedAt);

  const delivery = [
    method ? e(method) : "",
    number ? (trackingUrl ? textLink(number, trackingUrl) : e(number)) : "",
    estimate ? e(estimate) : "",
  ]
    .filter(Boolean)
    .join("<br>");

  const html = shell({
    palette,
    subject,
    preheader: "Find your delivery details inside.",
    header: storeHeader(brand, palette),
    headline: "Your order is on its way",
    intro,
    steps: tracker(
      palette,
      [
        ["Ordered", formatDate(input.orderedAt, true)],
        ["Shipped", formatDate(input.shippedAt, true)],
        ["Delivered", estimate],
      ],
      2
    ),
    cta,
    body:
      (secondaryOrderLink && statusUrl
        ? `<p style="margin:0 0 12px;text-align:center;font-size:13px;">${textLink("View your order", statusUrl)}</p>`
        : "") +
      card(
        heading("Delivery details") +
          orderMeta(orderNumber, dispatched ? `Dispatched ${dispatched}` : null) +
          columns(
            input.shippingAddress ? sub("Shipping address") + addressLinesHtml(input.shippingAddress) : "",
            delivery ? sub("Carrier & tracking") + delivery : ""
          ) +
          itemRows(input.items, input.currency, palette)
      ) + shopCard(brand, palette, statusUrl),
    footer: storeFooter(brand),
  });

  const text = textBody([
    "Your order is on its way",
    intro,
    dispatched && `Dispatched ${dispatched}`,
    "",
    method && `Carrier and method: ${method}`,
    number && `Tracking number: ${number}`,
    trackingUrl && `Track your parcel: ${trackingUrl}`,
    secondaryOrderLink && statusUrl && `View your order: ${statusUrl}`,
    estimate,
    input.shippingAddress && `\nShipping address:\n${input.shippingAddress.join("\n")}`,
    "",
    ...itemText(input.items, input.currency),
    !trackingUrl && cta && `\n${cta.label}: ${cta.url}`,
    ...storeFooterText(brand),
  ]);

  return { subject, html, text };
}

// ─── 4. Welcome / store ready (PixeoCommerce branded) ───────────────────────

export interface WelcomeInput {
  storeName: string;
  firstName?: string | null;
  dashboardUrl: string;
  storefrontUrl?: string | null;
  /** Site-mode (website plan or Portfolio): say "website" and drop shop steps. */
  isWebsite?: boolean;
  /** Stall-mode (PixeoCommerce Stalls): say "stall" and show stall setup steps. */
  isStall?: boolean;
}

export function renderWelcome(input: WelcomeInput): RenderedEmail {
  // Colours of www.pixeocommerce.com: warm cream, peach and near-black.
  const palette: EmailPalette = { tint: "#F7F3EE", accent: "#F4B6A6", action: "#111111", darkAccent: "#F4B6A6" };
  const stall = Boolean(input.isStall);
  const site = stall ? "stall" : input.isWebsite ? "website" : "store";
  const subject = stall ? `Your PixeoCommerce stall is ready` : `Your PixeoCommerce ${site} is ready`;
  const intro = stall
    ? `Welcome${input.firstName ? `, ${input.firstName}` : ""}. ${input.storeName} is ready to set up on PixeoCommerce Stalls.`
    : `Welcome${input.firstName ? `, ${input.firstName}` : ""}. ${input.storeName} is ready to set up in PixeoCommerce.`;
  const dashboard = safeUrl(input.dashboardUrl);
  const storefront = safeUrl(input.storefrontUrl);
  const stallSteps: [string, string][] = [
    ["Add your items", "Upload clear photos, set your price and condition, and publish your first listing."],
    ["Connect Stripe payouts", "Link your bank details so earnings go straight to you when orders complete."],
    ["Set your postage", "Add delivery rates or local collection before you start sharing."],
    ["Share your stall link", "Send buyers straight to your stall or print your stall QR code."],
  ];
  const allSteps: [string, string, boolean][] = [
    ["Set up your branding", `Add your logo, ${site} colours and contact details.`, true],
    ["Add your first product", "Upload images and set its price and stock.", false],
    ["Connect payments", "Connect Stripe in Settings so you can take orders.", false],
    ["Set up shipping", "Add delivery methods and rates before sharing your store.", false],
  ];
  // Websites skip shop-only steps; Stalls get their own seller checklist.
  const steps: [string, string][] = stall
    ? stallSteps
    : allSteps
        .filter(([, , forWebsite]) => !input.isWebsite || forWebsite)
        .map(([title, detail]) => [title, detail]);

  const visitLabel = stall ? "View your stall" : input.isWebsite ? "View website" : "Visit store";
  const ctaLabel = stall ? "Open your stall dashboard" : "Open your dashboard";

  const html = shell({
    palette,
    subject,
    preheader: stall ? "Your stall is ready for your first items." : "Your dashboard is ready for setup.",
    header: `${pixeoLogo(144)}<div class="wordmark" style="margin-top:-20px;font:700 22px/28px ${FONT};color:${palette.action};">PixeoCommerce</div>`,
    headline: `Your ${site} is ready`,
    intro,
    cta: dashboard ? { label: ctaLabel, url: dashboard } : null,
    body: card(
      heading("Get started") +
        steps
          .map(([title, detail]) => `<p style="margin:13px 0 0;"><strong>${e(title)}</strong><br><span ${MUTED}">${e(detail)}</span></p>`)
          .join("") +
        (storefront ? `<p style="margin:16px 0 0;">${visitLabel}: ${textLink(storefront, storefront)}</p>` : "")
    ),
    footer: `Need help? ${textLink("Contact PixeoCommerce", PIXEO_HELP_URL)}`,
  });

  const text = textBody([
    `Your ${site} is ready`,
    intro,
    "",
    dashboard && `${ctaLabel}: ${dashboard}`,
    storefront && `${visitLabel}: ${storefront}`,
    "",
    "Get started:",
    ...steps.map(([title, detail], i) => `${i + 1}. ${title}: ${detail}`),
    "",
    `Need help? ${PIXEO_HELP_URL}`,
  ]);

  return { subject, html, text };
}

// ─── 5. Tracking updated ────────────────────────────────────────────────────

export interface TrackingUpdatedInput {
  brand: EmailStoreBrand;
  orderNumber: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  statusUrl?: string | null;
}

export function renderTrackingUpdated(input: TrackingUpdatedInput): RenderedEmail {
  const { brand, orderNumber } = input;
  const palette = buildPalette(brand.accent);
  const subject = `Tracking updated for order ${orderNumber} · ${brand.name}`;
  const intro = `${brand.name} updated the tracking details for order ${orderNumber}.`;
  const trackingUrl = safeUrl(input.trackingUrl);
  const statusUrl = safeUrl(input.statusUrl);
  const cta = trackingUrl
    ? { label: "Track your parcel", url: trackingUrl }
    : statusUrl
    ? { label: "View order status", url: statusUrl }
    : visitStore(brand);
  const number = input.trackingNumber?.trim() || null;

  const html = shell({
    palette,
    subject,
    preheader: "Updated delivery tracking details inside.",
    header: storeHeader(brand, palette),
    headline: "Tracking details updated",
    intro,
    cta,
    body:
      card(
        heading("Carrier & tracking") +
          orderMeta(orderNumber, null) +
          `<div style="margin-top:12px;">` +
          (input.carrier ? `${e(input.carrier)}<br>` : "") +
          (number ? (trackingUrl ? textLink(number, trackingUrl) : e(number)) : "") +
          (statusUrl && trackingUrl
            ? `<div style="margin-top:10px;">${textLink("View order status", statusUrl)}</div>`
            : "") +
          `</div>`
      ) + shopCard(brand, palette),
    footer: storeFooter(brand),
  });

  const text = textBody([
    "Tracking details updated",
    intro,
    "",
    input.carrier && `Carrier: ${input.carrier}`,
    number && `Tracking number: ${number}`,
    trackingUrl && `Track your parcel: ${trackingUrl}`,
    statusUrl && `Order status: ${statusUrl}`,
    ...storeFooterText(brand),
  ]);

  return { subject, html, text };
}

// ─── 6. Delivered ───────────────────────────────────────────────────────────

export interface DeliveredInput {
  brand: EmailStoreBrand;
  orderNumber: string;
  orderedAt?: string | null;
  deliveredAt?: string | null;
  currency: string;
  items: EmailItem[];
  statusUrl?: string | null;
}

export function renderDelivered(input: DeliveredInput): RenderedEmail {
  const { brand, orderNumber } = input;
  const palette = buildPalette(brand.accent);
  const subject = `Order ${orderNumber} delivered · ${brand.name}`;
  const intro = `Your order ${orderNumber} from ${brand.name} has been marked as delivered.`;
  const statusUrl = safeUrl(input.statusUrl);
  const cta = statusUrl ? { label: "View order status", url: statusUrl } : visitStore(brand);
  const deliveredDate = formatDate(input.deliveredAt);

  const html = shell({
    palette,
    subject,
    preheader: "Your order has arrived.",
    header: storeHeader(brand, palette),
    headline: "Your order has been delivered",
    intro,
    steps: tracker(
      palette,
      [
        ["Ordered", formatDate(input.orderedAt, true)],
        ["Shipped", null],
        ["Delivered", formatDate(input.deliveredAt, true) || "Delivered"],
      ],
      3
    ),
    cta,
    body:
      card(
        heading("Order summary") +
          orderMeta(orderNumber, deliveredDate ? `Delivered ${deliveredDate}` : null) +
          itemRows(input.items, input.currency, palette)
      ) + shopCard(brand, palette),
    footer: storeFooter(brand),
  });

  const text = textBody([
    "Your order has been delivered",
    intro,
    deliveredDate && `Delivered ${deliveredDate}`,
    "",
    ...itemText(input.items, input.currency),
    cta && `\n${cta.label}: ${cta.url}`,
    ...storeFooterText(brand),
  ]);

  return { subject, html, text };
}

// ─── 7. Cancelled ───────────────────────────────────────────────────────────

export interface CancelledInput {
  brand: EmailStoreBrand;
  orderNumber: string;
  currency: string;
  refundedAmount?: number | null;
  reason?: string | null;
  items: EmailItem[];
  statusUrl?: string | null;
}

export function renderCancelled(input: CancelledInput): RenderedEmail {
  const { brand, orderNumber } = input;
  const palette = buildPalette(brand.accent);
  const subject = `Order ${orderNumber} cancelled · ${brand.name}`;
  const refunded =
    input.refundedAmount && input.refundedAmount > 0
      ? formatMoney(input.refundedAmount, input.currency)
      : null;
  const intro = refunded
    ? `Order ${orderNumber} from ${brand.name} has been cancelled. A refund of ${refunded} has been issued.`
    : `Order ${orderNumber} from ${brand.name} has been cancelled.`;
  const statusUrl = safeUrl(input.statusUrl);
  const cta = statusUrl ? { label: "View order status", url: statusUrl } : visitStore(brand);

  const html = shell({
    palette,
    subject,
    preheader: intro,
    header: storeHeader(brand, palette),
    headline: "Order cancelled",
    intro,
    cta,
    body:
      card(
        heading("Cancellation details") +
          orderMeta(orderNumber, null) +
          (input.reason ? `<p style="margin:10px 0 0;"><strong>Reason:</strong> ${e(input.reason)}</p>` : "") +
          (refunded ? `<p style="margin:8px 0 0;"><strong>Refunded:</strong> ${e(refunded)}</p>` : "") +
          itemRows(input.items, input.currency, palette)
      ) + shopCard(brand, palette),
    footer: storeFooter(brand),
  });

  const text = textBody([
    "Order cancelled",
    intro,
    input.reason && `Reason: ${input.reason}`,
    refunded && `Refunded: ${refunded}`,
    "",
    ...itemText(input.items, input.currency),
    cta && `\n${cta.label}: ${cta.url}`,
    ...storeFooterText(brand),
  ]);

  return { subject, html, text };
}

// ─── 8. Refunded ────────────────────────────────────────────────────────────

export interface RefundedInput {
  brand: EmailStoreBrand;
  orderNumber: string;
  currency: string;
  refundAmount: number;
  isFullRefund: boolean;
  statusUrl?: string | null;
}

export function renderRefunded(input: RefundedInput): RenderedEmail {
  const { brand, orderNumber } = input;
  const palette = buildPalette(brand.accent);
  const amount = formatMoney(input.refundAmount, input.currency);
  const subject = `Refund issued for order ${orderNumber} · ${brand.name}`;
  const intro = input.isFullRefund
    ? `${brand.name} has issued a full refund of ${amount} for order ${orderNumber}.`
    : `${brand.name} has issued a partial refund of ${amount} for order ${orderNumber}.`;
  const statusUrl = safeUrl(input.statusUrl);
  const cta = statusUrl ? { label: "View order status", url: statusUrl } : visitStore(brand);

  const html = shell({
    palette,
    subject,
    preheader: `${amount} refunded for order ${orderNumber}.`,
    header: storeHeader(brand, palette),
    headline: "Refund issued",
    intro,
    cta,
    body:
      card(
        heading("Refund summary") +
          orderMeta(orderNumber, null) +
          `<div style="margin-top:12px;">` +
          totalBlock(palette, amount) +
          `</div>` +
          `<p ${MUTED}margin:12px 0 0;font-size:13px;">Refunds typically appear on your statement within 5–10 business days.</p>`
      ) + shopCard(brand, palette),
    footer: storeFooter(brand),
  });

  const text = textBody([
    "Refund issued",
    intro,
    `Refund amount: ${amount}`,
    "Refunds typically appear on your statement within 5-10 business days.",
    cta && `\n${cta.label}: ${cta.url}`,
    ...storeFooterText(brand),
  ]);

  return { subject, html, text };
}

// ─── Stall messages and offers ──────────────────────────────────────────────

export interface StallEmailInput {
  brand: EmailStoreBrand;
  subject: string;
  preheader: string;
  headline: string;
  intro: string;
  cta: { label: string; url: string };
  /** The other side's words, shown as written. */
  quote?: { label: string; text: string } | null;
  facts?: [string, string][];
  note?: string | null;
  unsubscribeUrl: string;
  /** Footer link wording. Default "Turn off stall emails". */
  unsubscribeLabel?: string;
}

export function renderStallEmail(input: StallEmailInput): RenderedEmail {
  const palette = buildPalette(input.brand.accent);
  const facts = input.facts ?? [];
  const quote = input.quote?.text
    ? card(
        sub(input.quote.label) +
          `<p style="margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;">${e(input.quote.text).replace(/\n/g, "<br>")}</p>`
      )
    : "";
  const details = facts.length
    ? card(
        table(
          facts
            .map(
              ([label, value]) =>
                `<tr><td ${MUTED}padding:4px 8px 4px 0;">${e(label)}</td><td align="right" style="padding:4px 0;font-weight:700;">${e(value)}</td></tr>`
            )
            .join("")
        ),
        quote ? 12 : 0
      )
    : "";
  const note = input.note ? `<p ${MUTED}margin:14px 2px 0;font-size:13px;line-height:20px;">${e(input.note)}</p>` : "";
  const unsubscribe = `<div style="margin-top:8px;">${textLink(input.unsubscribeLabel || "Turn off stall emails", input.unsubscribeUrl)}</div>`;

  return {
    subject: input.subject,
    html: shell({
      palette,
      subject: input.subject,
      preheader: input.preheader,
      header: storeHeader(input.brand, palette),
      headline: input.headline,
      intro: input.intro,
      cta: input.cta,
      body: quote + details + note,
      footer: storeFooter(input.brand) + unsubscribe,
    }),
    text: textBody([
      input.headline,
      "",
      input.intro,
      input.quote?.text ? `\n${input.quote.label}:\n${input.quote.text}` : null,
      facts.length ? "" : null,
      ...facts.map(([label, value]) => `${label}: ${value}`),
      input.note ? `\n${input.note}` : null,
      "",
      `${input.cta.label}: ${input.cta.url}`,
      ...storeFooterText(input.brand),
      `${input.unsubscribeLabel || "Turn off stall emails"}: ${input.unsubscribeUrl}`,
    ]),
  };
}

// ─── Shared PixeoCommerce Stalls platform email helpers ─────────────────────

const PIXEO_PALETTE: EmailPalette = { tint: "#F7F3EE", accent: "#F4B6A6", action: "#111111", darkAccent: "#F4B6A6" };

function pixeoHeader(): string {
  return `${pixeoLogo(144)}<div class="wordmark" style="margin-top:-20px;font:700 22px/28px ${FONT};color:${PIXEO_PALETTE.action};">PixeoCommerce</div>`;
}

function factsCard(rows: [string, string][], marginTop = 0): string {
  const clean = rows.filter(([, value]) => Boolean(value));
  if (!clean.length) return "";
  return card(
    table(
      clean
        .map(
          ([label, value]) =>
            `<tr><td ${MUTED}padding:5px 10px 5px 0;">${e(label)}</td><td align="right" style="padding:5px 0;font-weight:700;">${e(value)}</td></tr>`
        )
        .join("")
    ),
    marginTop
  );
}

/** Turns a plan code like "stall-plus" or "stall_pro" into "Stall Plus" / "Stall Pro". */
export function formatStallPlanName(planCode?: string | null): string {
  const raw = String(planCode || "").trim().toLowerCase();
  if (!raw) return "Stall";
  if (raw === "stall-basic" || raw === "stall_basic" || raw === "basic") return "Stall Basic";
  if (raw === "stall-plus" || raw === "stall_plus" || raw === "plus") return "Stall Plus";
  if (raw === "stall-pro" || raw === "stall_pro" || raw === "pro") return "Stall Pro";
  return raw
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function platformEmail(opts: {
  subject: string;
  preheader: string;
  headline: string;
  intro: string;
  cta?: { label: string; url: string } | null;
  facts?: [string, string][];
  bodyHtml?: string;
  bodyText?: string[];
  note?: string | null;
}): RenderedEmail {
  const ctaUrl = opts.cta ? safeUrl(opts.cta.url) : null;
  const cta = ctaUrl && opts.cta ? { label: opts.cta.label, url: ctaUrl } : null;
  const details = factsCard(opts.facts || []);
  const extra = opts.bodyHtml ? card(opts.bodyHtml, details ? 12 : 0) : "";
  const noteHtml = opts.note
    ? `<p ${MUTED}margin:14px 2px 0;font-size:13px;line-height:20px;">${e(opts.note)}</p>`
    : "";

  const html = shell({
    palette: PIXEO_PALETTE,
    subject: opts.subject,
    preheader: opts.preheader,
    header: pixeoHeader(),
    headline: opts.headline,
    intro: opts.intro,
    cta,
    body: details + extra + noteHtml,
    footer: `Need help? ${textLink("Contact PixeoCommerce", PIXEO_HELP_URL)}`,
  });

  const text = textBody([
    opts.headline,
    "",
    opts.intro,
    ...(opts.facts && opts.facts.length ? ["", ...opts.facts.map(([k, v]) => `${k}: ${v}`)] : []),
    ...(opts.bodyText && opts.bodyText.length ? ["", ...opts.bodyText] : []),
    ...(opts.note ? ["", opts.note] : []),
    ...(cta ? ["", `${cta.label}: ${cta.url}`] : []),
    "",
    `Need help? ${PIXEO_HELP_URL}`,
  ]);

  return { subject: opts.subject, html, text };
}

// ─── Review request (uses store logo, accent colour & help link) ─────────────

export interface ReviewRequestInput {
  brand: EmailStoreBrand;
  orderNumber: string;
  productName: string;
  reviewUrl: string;
}

export function renderReviewRequest(input: ReviewRequestInput): RenderedEmail {
  const palette = buildPalette(input.brand.accent);
  const url = safeUrl(input.reviewUrl);
  const help = safeEmail(input.brand.helpEmail);
  const subject = `How was your order from ${input.brand.name}?`;
  const intro = `Thank you for ordering from ${input.brand.name} (order ${input.orderNumber}).`;
  const body = card(
    heading("Share your thoughts") +
      `<p style="margin:8px 0 0;">If you have a moment, let other buyers know what you thought of <strong>${e(input.productName)}</strong>.</p>` +
      (help
        ? `<p ${MUTED}margin:14px 0 0;font-size:13px;">Questions about your order? Contact ${textLink(help, `mailto:${help}`)}.</p>`
        : "")
  );

  return {
    subject,
    html: shell({
      palette,
      subject,
      preheader: `Tell us what you thought of ${input.productName}.`,
      header: storeHeader(input.brand, palette),
      headline: "How was your order?",
      intro,
      cta: url ? { label: "Write a review", url } : null,
      body,
      footer: storeFooter(input.brand),
    }),
    text: textBody([
      "How was your order?",
      intro,
      "",
      `If you have a moment, let other buyers know what you thought of ${input.productName}.`,
      url ? `Write a review: ${url}` : null,
      ...storeFooterText(input.brand),
    ]),
  };
}

// ─── Self-serve Stall welcome ───────────────────────────────────────────────

export interface StallWelcomeInput {
  stallName: string;
  firstName?: string | null;
  dashboardUrl: string;
  stallUrl?: string | null;
}

export function renderStallWelcome(input: StallWelcomeInput): RenderedEmail {
  return renderWelcome({
    storeName: input.stallName,
    firstName: input.firstName,
    dashboardUrl: input.dashboardUrl,
    storefrontUrl: input.stallUrl,
    isStall: true,
  });
}

// ─── Payout released ────────────────────────────────────────────────────────

export interface PayoutReleasedInput {
  stallName: string;
  firstName?: string | null;
  amount: number;
  currency: string;
  orderNumber?: string | null;
  arrivalEstimate?: string | null;
  payoutsUrl: string;
}

export function renderPayoutReleased(input: PayoutReleasedInput): RenderedEmail {
  const money = formatMoney(input.amount, input.currency || "GBP");
  const facts: [string, string][] = [
    ["Stall", input.stallName],
    ["Amount sent", money],
    ...(input.orderNumber ? [["Order", input.orderNumber] as [string, string]] : []),
    ...(input.arrivalEstimate ? [["Expected arrival", input.arrivalEstimate] as [string, string]] : []),
  ];
  return platformEmail({
    subject: `Payout sent: ${money} for ${input.stallName}`,
    preheader: `${money} is on its way to your Stripe account.`,
    headline: "Your payout is on the way",
    intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, we have released ${money} to your connected Stripe account for ${input.stallName}.`,
    cta: { label: "View payouts", url: input.payoutsUrl },
    facts,
    note: "Bank arrival times depend on your bank and usually take 1 to 3 working days.",
  });
}

// ─── Dispute / chargeback notice ────────────────────────────────────────────

export type DisputeStatus = "opened" | "under_review" | "won" | "lost" | "warning_closed";

export interface DisputeNoticeInput {
  stallName: string;
  firstName?: string | null;
  status: DisputeStatus;
  orderNumber: string;
  amount: number;
  currency: string;
  reason?: string | null;
  dueBy?: string | null;
  dashboardUrl: string;
  /** The order is frozen for our team to check before any money moves. */
  needsReview?: boolean;
}

export function renderDisputeNotice(input: DisputeNoticeInput): RenderedEmail {
  const money = formatMoney(input.amount, input.currency || "GBP");
  const copy: Record<DisputeStatus, { subject: string; headline: string; intro: string; cta: string; note: string }> = {
    opened: {
      subject: `Dispute opened on order ${input.orderNumber}`,
      headline: "Action needed: dispute opened",
      intro: `A buyer opened a dispute for ${money} on order ${input.orderNumber} from ${input.stallName}.`,
      cta: "Review dispute",
      note: "Please send postage proof or helpful details as soon as possible so we can respond before the deadline.",
    },
    under_review: {
      subject: `Dispute under review for order ${input.orderNumber}`,
      headline: "Dispute under review",
      intro: `Your evidence for order ${input.orderNumber} (${money}) has been submitted and is being reviewed by the buyer's bank.`,
      cta: "View dispute",
      note: "We will email you as soon as the bank shares its decision.",
    },
    won: {
      subject: `Dispute resolved in your favour: ${input.orderNumber}`,
      headline: "Dispute won",
      intro: `Good news. The dispute for ${money} on order ${input.orderNumber} was resolved in your favour.`,
      cta: "View order",
      note: "Any held funds will follow your normal payout schedule.",
    },
    lost: {
      subject: `Dispute closed for order ${input.orderNumber}`,
      headline: "Dispute closed",
      intro: `The buyer's bank decided the dispute for ${money} on order ${input.orderNumber} in the buyer's favour.`,
      cta: "View order",
      note: "The disputed amount has been returned to the buyer.",
    },
    warning_closed: {
      subject: `Bank question closed: ${input.orderNumber}`,
      headline: "Bank question closed",
      intro: `The buyer's bank asked about the ${money} payment on order ${input.orderNumber} and has closed the question. No chargeback was made.`,
      cta: "View order",
      note: input.needsReview
        ? "Money had already moved for this order, so PixeoCommerce will check it before anything more is paid."
        : "Your payout follows its normal schedule.",
    },
  };
  const c = copy[input.status];
  const facts: [string, string][] = [
    ["Stall", input.stallName],
    ["Order", input.orderNumber],
    ["Amount", money],
    ...(input.reason ? [["Reason", input.reason] as [string, string]] : []),
    ...(input.dueBy ? [["Respond by", input.dueBy] as [string, string]] : []),
  ];
  return platformEmail({
    subject: c.subject,
    preheader: c.intro,
    headline: c.headline,
    intro: input.firstName ? `Hi ${input.firstName}, ${c.intro}` : c.intro,
    cta: { label: c.cta, url: input.dashboardUrl },
    facts,
    note: c.note,
  });
}

// ─── Gift plan emails (granted / 7-day warning / expired) ────────────────────

export interface GiftGrantedInput {
  stallName: string;
  firstName?: string | null;
  planCode?: string | null;
  endsOn: string;
  note?: string | null;
  dashboardUrl: string;
}

export function renderGiftGranted(input: GiftGrantedInput): RenderedEmail {
  const planName = formatStallPlanName(input.planCode);
  return platformEmail({
    subject: `You have been gifted ${planName} for ${input.stallName}`,
    preheader: `Enjoy ${planName} free until ${input.endsOn}.`,
    headline: `Your ${planName} gift is live`,
    intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, we have unlocked ${planName} on ${input.stallName} free until ${input.endsOn}.`,
    cta: { label: "Open your stall dashboard", url: input.dashboardUrl },
    facts: [
      ["Stall", input.stallName],
      ["Gifted plan", planName],
      ["Ends on", input.endsOn],
    ],
    bodyHtml: input.note ? `<p style="margin:0;"><strong>Note from PixeoCommerce:</strong><br>${e(input.note)}</p>` : undefined,
    bodyText: input.note ? [`Note from PixeoCommerce: ${input.note}`] : undefined,
    note: "We will remind you 7 days before your gifted plan ends. Nothing is charged automatically.",
  });
}

export interface GiftExpiringInput {
  stallName: string;
  firstName?: string | null;
  planCode?: string | null;
  endDate: string;
  upgradeUrl: string;
}

export function renderGiftExpiring(input: GiftExpiringInput): RenderedEmail {
  const planName = formatStallPlanName(input.planCode);
  return platformEmail({
    subject: `Your free ${planName} plan ends on ${input.endDate}`,
    preheader: `${input.stallName} moves back to Stall Basic on ${input.endDate}.`,
    headline: `Your free ${planName} ends soon`,
    intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, your free ${planName} plan for ${input.stallName} ends on ${input.endDate}.`,
    cta: { label: "Upgrade your stall plan", url: input.upgradeUrl },
    facts: [
      ["Stall", input.stallName],
      ["Current plan", planName],
      ["Ends on", input.endDate],
      ["Moves to", "Stall Basic (10 items)"],
    ],
    note: "Extra items and Plus/Pro features will be hidden, not deleted, so nothing is lost if you upgrade later.",
  });
}

export interface GiftExpiredInput {
  stallName: string;
  firstName?: string | null;
  previousPlanCode?: string | null;
  hiddenItemsCount: number;
  upgradeUrl: string;
}

export function renderGiftExpired(input: GiftExpiredInput): RenderedEmail {
  const prevPlan = formatStallPlanName(input.previousPlanCode);
  const hiddenLine =
    input.hiddenItemsCount > 0
      ? `${input.hiddenItemsCount} ${input.hiddenItemsCount === 1 ? "item was" : "items were"} hidden (not deleted).`
      : "No active items needed to be hidden.";
  return platformEmail({
    subject: `${input.stallName} has moved to Stall Basic`,
    preheader: `Your free ${prevPlan} gift has ended.`,
    headline: "Your stall is now on Stall Basic",
    intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, your free ${prevPlan} plan for ${input.stallName} has ended and your stall has moved back to Stall Basic.`,
    cta: { label: "View plan options", url: input.upgradeUrl },
    facts: [
      ["Stall", input.stallName],
      ["Previous plan", prevPlan],
      ["Current plan", "Stall Basic"],
      ["Hidden items", String(input.hiddenItemsCount)],
    ],
    note: `${hiddenLine} Upgrade anytime to bring extra items and Plus/Pro features straight back live.`,
  });
}

// ─── Paid Stall plan changed (started / changed / cancelled) ─────────────────

export type StallPlanEvent = "started" | "changed" | "cancelled";

export interface StallPlanChangedInput {
  stallName: string;
  firstName?: string | null;
  event: StallPlanEvent;
  newPlanCode: string;
  previousPlanCode?: string | null;
  priceLabel?: string | null;
  effectiveDate?: string | null;
  billingUrl: string;
}

export function renderStallPlanChanged(input: StallPlanChangedInput): RenderedEmail {
  const newPlan = formatStallPlanName(input.newPlanCode);
  const prevPlan = input.previousPlanCode ? formatStallPlanName(input.previousPlanCode) : null;
  const copy: Record<StallPlanEvent, { subject: string; headline: string; intro: string; note: string }> = {
    started: {
      subject: `Welcome to ${newPlan} for ${input.stallName}`,
      headline: `${newPlan} is active`,
      intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, your ${newPlan} plan is now active for ${input.stallName}.`,
      note: "All features included in your plan are unlocked right away in your stall dashboard.",
    },
    changed: {
      subject: `Your plan for ${input.stallName} changed to ${newPlan}`,
      headline: `Plan updated to ${newPlan}`,
      intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, your stall ${input.stallName} has changed${prevPlan ? ` from ${prevPlan}` : ""} to ${newPlan}.`,
      note: "You can review your billing details and invoices anytime in your stall dashboard.",
    },
    cancelled: {
      subject: `${prevPlan || newPlan} cancelled for ${input.stallName}`,
      headline: "Plan cancellation confirmed",
      intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, your paid plan for ${input.stallName} has been cancelled.`,
      note: input.effectiveDate
        ? `Your current features stay active until ${input.effectiveDate}, then your stall moves to Stall Basic.`
        : "Your stall will move back to Stall Basic. Extra items are hidden, never deleted.",
    },
  };
  const c = copy[input.event];
  const facts: [string, string][] = [
    ["Stall", input.stallName],
    ...(prevPlan ? [["Previous plan", prevPlan] as [string, string]] : []),
    ["New plan", input.event === "cancelled" ? "Stall Basic" : newPlan],
    ...(input.priceLabel ? [["Price", input.priceLabel] as [string, string]] : []),
    ...(input.effectiveDate ? [["Effective date", input.effectiveDate] as [string, string]] : []),
  ];
  return platformEmail({
    subject: c.subject,
    preheader: c.intro,
    headline: c.headline,
    intro: c.intro,
    cta: { label: "Manage your plan", url: input.billingUrl },
    facts,
    note: c.note,
  });
}

// ─── Moderation notice (warning / paused / closed / payouts frozen) ──────────

export type StallModerationKind = "warning" | "paused" | "closed" | "payouts_frozen";

export interface StallModerationNoticeInput {
  upgraded?: boolean;
  /** What the owner's shop is called; wins over `upgraded`. */
  siteWord?: "stall" | "store" | "website";
  stallName: string;
  firstName?: string | null;
  kind: StallModerationKind;
  reason: string;
  dashboardUrl: string;
}

export function renderStallModerationNotice(input: StallModerationNoticeInput): RenderedEmail {
  const word = input.siteWord ?? (input.upgraded ? "store" : "stall");
  const copy: Record<StallModerationKind, { subject: string; headline: string; intro: string; note: string }> = {
    warning: {
      subject: `Important notice about your ${word} "${input.stallName}"`,
      headline: "Moderation warning",
      intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, our moderation team sent a warning regarding your ${word} ${input.stallName}.`,
      note: `Please review your listings to avoid your ${word} being paused or closed.`,
    },
    paused: {
      subject: `Your ${word} "${input.stallName}" has been paused`,
      headline: `Your ${word} is paused`,
      intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, we have temporarily paused ${input.stallName} while we review an issue.`,
      note: `Buyers cannot place new orders or send messages while your ${word} is paused. Reply to PixeoCommerce support if you have questions.`,
    },
    closed: {
      subject: `Your ${word} "${input.stallName}" has been closed`,
      headline: `Your ${word} has been closed`,
      intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, our team has closed ${input.stallName}.`,
      note: "If you believe this was a mistake, contact PixeoCommerce support.",
    },
    payouts_frozen: {
      subject: `Payouts paused for "${input.stallName}"`,
      headline: "Payouts temporarily held",
      intro: `Hi${input.firstName ? ` ${input.firstName}` : ""}, payouts for ${input.stallName} have been temporarily held pending a review.`,
      note: "Please reply via PixeoCommerce support with any requested information so we can resolve this quickly.",
    },
  };
  const c = copy[input.kind];
  return platformEmail({
    subject: c.subject,
    preheader: c.intro,
    headline: c.headline,
    intro: c.intro,
    cta: { label: word === "stall" ? "Open your stall dashboard" : "Open your dashboard", url: input.dashboardUrl },
    bodyHtml: `<div ${MUTED}font-size:12px;text-transform:uppercase;letter-spacing:0.06em;font-weight:700;">Details</div><p style="margin:6px 0 0;white-space:pre-wrap;">${e(input.reason)}</p>`,
    bodyText: [`Details: ${input.reason}`],
    note: c.note,
  });
}
