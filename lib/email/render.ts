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

/** Store logos: public HTTPS PNG or JPG only. SVG and anything else fall back to the name. */
export function safeLogoUrl(value?: string | null): string | null {
  const url = safeUrl(value);
  if (!url || !url.startsWith("https:")) return null;
  return /\.(png|jpe?g)$/i.test(new URL(url).pathname) ? url : null;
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
    const height = compact ? 40 : 56;
    return `<img src="${e(logo)}" alt="${e(brand.name)}" height="${height}" style="display:block;margin:0 ${compact ? "0" : "auto"};width:auto;height:auto;max-height:${height}px;max-width:220px;background-color:#FFFDF9;color:#202020;border-radius:6px;">`;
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

const lines = (values: string[]) => values.map(e).join("<br>");

function shopCard(brand: EmailStoreBrand, palette: EmailPalette): string {
  const help = safeEmail(brand.helpEmail);
  const identity =
    storeMark(brand, palette, true) +
    (safeLogoUrl(brand.logoUrl) ? `<div><strong>${e(brand.name)}</strong></div>` : "") +
    (help ? `<div style="font-size:13px;">${textLink(help, `mailto:${help}`)}</div>` : "");
  return card(
    heading("Shop information") +
      table(
        `<tr><td class="stack" valign="middle" style="padding-right:10px;">${identity}</td>` +
          (help
            ? `<td class="stack stack-follow shop-button" align="right" valign="middle">${button(palette, "Help with order", `mailto:${help}`, 164)}</td>`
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
@media(max-width:520px){
.outer{padding:12px 8px!important}.gutter{padding-left:14px!important;padding-right:14px!important}.hero{padding:25px 16px 24px!important}.hero-title{font-size:28px!important;line-height:33px!important}.card{padding:16px!important}
.stack{display:block!important;width:auto!important;padding:0!important}.stack-follow{padding-top:14px!important}.shop-button{text-align:left!important}
}
@media(prefers-color-scheme:dark){
.canvas{background-color:#101112!important}.shell,.card{background-color:#1C1E21!important;color:#F3F1EC!important}.tint{background-color:#292C2F!important;color:#F3F1EC!important}.line,.card{border-color:#404247!important}.muted{color:#C3C1BA!important}.text-link{color:#F3F1EC!important}.wordmark{color:${p.darkAccent}!important}.progress-on{background-color:${p.darkAccent}!important}.progress-off{background-color:#54575B!important}.action{background-color:${p.darkAccent}!important;color:#17191B!important}
}
[data-ogsb] .canvas{background-color:#101112!important}[data-ogsb] .shell,[data-ogsb] .card{background-color:#1C1E21!important}[data-ogsb] .tint{background-color:#292C2F!important}[data-ogsc] .shell,[data-ogsc] .card,[data-ogsc] .text-link{color:#F3F1EC!important}[data-ogsc] .muted{color:#C3C1BA!important}
</style></head>
<body class="canvas" bgcolor="#EEEDE9" style="margin:0;padding:0;background-color:#EEEDE9;">
<div aria-hidden="true" style="display:none;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${e(opts.preheader)}</div>
<table role="presentation" class="canvas" bgcolor="#EEEDE9" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#EEEDE9;"><tr><td class="outer" align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="shell" bgcolor="#FDFCF9" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#FDFCF9;color:#202020;font:400 15px/22px ${FONT};border-radius:14px;">
<tr><td class="tint hero" align="center" bgcolor="${p.tint}" style="padding:32px 36px 30px;background-color:${p.tint};border-top:5px solid ${p.accent};border-radius:14px 14px 0 0;">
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
  return url ? { label: "Visit store", url } : null;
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
  tax?: number | null;
  total: number;
  shippingAddress?: string[] | null;
  billingAddress?: string[] | null;
  payment?: string | null;
  estimate?: string | null;
  statusUrl?: string | null;
}

export function moneyRows(input: ConfirmationInput): [string, string][] {
  const money = (value: number) => formatMoney(value, input.currency);
  const rows: [string, string][] = [];
  const shipping = input.shippingCost ?? 0;
  const discount = input.discountAmount ?? 0;
  const tax = input.tax ?? 0;
  if (input.subtotal != null) rows.push(["Subtotal", money(input.subtotal)]);
  if (input.shippingCost != null && (shipping > 0 || input.shippingAddress)) {
    rows.push(["Delivery", shipping > 0 ? money(shipping) : "Free"]);
  }
  if (discount > 0) rows.push(["Discount", `−${money(discount)}`]);
  if (tax > 0) {
    const included =
      input.subtotal != null && Math.abs(input.subtotal + shipping - discount - input.total) < 0.005;
    rows.push([included ? "VAT included" : "VAT", money(tax)]);
  }
  return rows;
}

export function renderOrderConfirmation(input: ConfirmationInput): RenderedEmail {
  const { brand, orderNumber } = input;
  const palette = buildPalette(brand.accent);
  const firstName = input.customerName?.trim().split(/\s+/)[0];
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
    shipping ? sub("Shipping address") + lines(shipping) : "",
    billing
      ? `<div style="margin-top:${shipping ? 10 : 0}px;">${sub("Billing address")}${sameBilling ? "Same as shipping" : lines(billing)}</div>`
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
          (addresses || money ? columns(addresses, money) : `<div style="height:14px;"></div>`) +
          totalBlock(palette, total)
      ) + shopCard(brand, palette),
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
  const intro = `${orderNumber} is ready to review in your store dashboard.`;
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
      card(
        heading("Delivery details") +
          orderMeta(orderNumber, dispatched ? `Dispatched ${dispatched}` : null) +
          columns(
            input.shippingAddress ? sub("Shipping address") + lines(input.shippingAddress) : "",
            delivery ? sub("Carrier & tracking") + delivery : ""
          ) +
          itemRows(input.items, input.currency, palette)
      ) + shopCard(brand, palette),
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
}

export function renderWelcome(input: WelcomeInput): RenderedEmail {
  // Colours of www.pixeocommerce.com: warm cream, peach and near-black.
  const palette: EmailPalette = { tint: "#F7F3EE", accent: "#F4B6A6", action: "#111111", darkAccent: "#F4B6A6" };
  const site = input.isWebsite ? "website" : "store";
  const subject = `Your PixeoCommerce ${site} is ready`;
  const intro = `Welcome${input.firstName ? `, ${input.firstName}` : ""}. ${input.storeName} is ready to set up in PixeoCommerce.`;
  const dashboard = safeUrl(input.dashboardUrl);
  const storefront = safeUrl(input.storefrontUrl);
  const allSteps: [string, string, boolean][] = [
    ["Set up your branding", `Add your logo, ${site} colours and contact details.`, true],
    ["Add your first product", "Upload images and set its price and stock.", false],
    ["Connect payments", "Connect Stripe in Settings so you can take orders.", false],
    ["Set up shipping", "Add delivery methods and rates before sharing your store.", false],
  ];
  // One email for both: websites skip the shop-only steps (products, payments, shipping).
  const steps: [string, string][] = allSteps
    .filter(([, , forWebsite]) => !input.isWebsite || forWebsite)
    .map(([title, detail]) => [title, detail]);

  const html = shell({
    palette,
    subject,
    preheader: "Your dashboard is ready for setup.",
    header: `${pixeoLogo(144)}<div class="wordmark" style="margin-top:-20px;font:700 22px/28px ${FONT};color:${palette.action};">PixeoCommerce</div>`,
    headline: `Your ${site} is ready`,
    intro,
    cta: dashboard ? { label: "Open your dashboard", url: dashboard } : null,
    body: card(
      heading("Get started") +
        steps
          .map(([title, detail]) => `<p style="margin:13px 0 0;"><strong>${e(title)}</strong><br><span ${MUTED}">${e(detail)}</span></p>`)
          .join("") +
        (storefront ? `<p style="margin:16px 0 0;">${input.isWebsite ? "View website" : "Visit store"}: ${textLink(storefront, storefront)}</p>` : "")
    ),
    footer: `Need help? ${textLink("Contact PixeoCommerce", PIXEO_HELP_URL)}`,
  });

  const text = textBody([
    `Your ${site} is ready`,
    intro,
    "",
    dashboard && `Open your dashboard: ${dashboard}`,
    storefront && `${input.isWebsite ? "View website" : "Visit store"}: ${storefront}`,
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
  const unsubscribe = `<div style="margin-top:8px;">${textLink("Turn off stall emails", input.unsubscribeUrl)}</div>`;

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
      `Turn off stall emails: ${input.unsubscribeUrl}`,
    ]),
  };
}
