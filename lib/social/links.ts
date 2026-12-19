/**
 * The one list of social networks every store and website can link to.
 * Saved in stores.social_links as { instagram: url, ..., _order: "linkedin,instagram" }.
 */

export const SOCIAL_PLATFORMS = [
  "instagram", "tiktok", "x", "facebook", "youtube", "pinterest", "linkedin", "threads", "snapchat",
  "whatsapp", "bluesky", "telegram", "discord", "twitch", "reddit", "tumblr", "vimeo", "spotify",
  "soundcloud", "etsy", "behance", "dribbble", "google", "nextdoor", "houzz", "trustpilot",
  "email", "website",
] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

/** jsonb does not keep key order, so the owner's order is saved under its own key. */
export const SOCIAL_ORDER_KEY = "_order";

type PlatformRule = {
  label: string;
  /** Hosts a link may point to (subdomains included). Empty = any host. */
  domains: readonly (string | RegExp)[];
  /** Where a bare handle goes. Missing = the owner has to paste a link. */
  base?: string;
  /** Example shown in the empty box. */
  hint: string;
};

const handleHint = (domain: string) => `@yourname or https://${domain}/yourname`;

export const SOCIAL_RULES: Record<SocialPlatform, PlatformRule> = {
  instagram: { label: "Instagram", domains: ["instagram.com", "instagr.am"], base: "https://www.instagram.com/", hint: handleHint("instagram.com") },
  tiktok: { label: "TikTok", domains: ["tiktok.com"], base: "https://www.tiktok.com/@", hint: "@yourname or https://tiktok.com/@yourname" },
  x: { label: "X", domains: ["x.com", "twitter.com"], base: "https://x.com/", hint: handleHint("x.com") },
  facebook: { label: "Facebook", domains: ["facebook.com", "fb.com", "fb.me"], base: "https://www.facebook.com/", hint: "yourname or https://facebook.com/yourname" },
  youtube: { label: "YouTube", domains: ["youtube.com", "youtu.be"], base: "https://www.youtube.com/@", hint: "@yourname or https://youtube.com/@yourname" },
  pinterest: { label: "Pinterest", domains: [/(^|\.)pinterest\.[a-z]{2,3}(\.[a-z]{2})?$/, "pin.it"], base: "https://www.pinterest.com/", hint: handleHint("pinterest.com") },
  linkedin: { label: "LinkedIn", domains: ["linkedin.com", "lnkd.in"], base: "https://www.linkedin.com/in/", hint: "https://linkedin.com/company/yourname" },
  threads: { label: "Threads", domains: ["threads.net", "threads.com"], base: "https://www.threads.net/@", hint: "@yourname or https://threads.net/@yourname" },
  snapchat: { label: "Snapchat", domains: ["snapchat.com"], base: "https://www.snapchat.com/add/", hint: "yourname or https://snapchat.com/add/yourname" },
  whatsapp: { label: "WhatsApp", domains: ["wa.me", "whatsapp.com"], base: "https://wa.me/", hint: "+44 7700 900123 or https://wa.me/447700900123" },
  bluesky: { label: "Bluesky", domains: ["bsky.app"], base: "https://bsky.app/profile/", hint: "@yourname.bsky.social" },
  telegram: { label: "Telegram", domains: ["t.me", "telegram.me"], base: "https://t.me/", hint: handleHint("t.me") },
  discord: { label: "Discord", domains: ["discord.gg", "discord.com"], base: "https://discord.gg/", hint: "https://discord.gg/yourinvite" },
  twitch: { label: "Twitch", domains: ["twitch.tv"], base: "https://www.twitch.tv/", hint: handleHint("twitch.tv") },
  reddit: { label: "Reddit", domains: ["reddit.com", "redd.it"], base: "https://www.reddit.com/user/", hint: "u/yourname or r/yourcommunity" },
  tumblr: { label: "Tumblr", domains: ["tumblr.com"], base: "https://www.tumblr.com/", hint: handleHint("tumblr.com") },
  vimeo: { label: "Vimeo", domains: ["vimeo.com"], base: "https://vimeo.com/", hint: handleHint("vimeo.com") },
  spotify: { label: "Spotify", domains: ["spotify.com", "spotify.link"], hint: "https://open.spotify.com/artist/..." },
  soundcloud: { label: "SoundCloud", domains: ["soundcloud.com"], base: "https://soundcloud.com/", hint: handleHint("soundcloud.com") },
  etsy: { label: "Etsy", domains: ["etsy.com", "etsy.me"], base: "https://www.etsy.com/shop/", hint: "yourshop or https://etsy.com/shop/yourshop" },
  behance: { label: "Behance", domains: ["behance.net"], base: "https://www.behance.net/", hint: handleHint("behance.net") },
  dribbble: { label: "Dribbble", domains: ["dribbble.com"], base: "https://dribbble.com/", hint: handleHint("dribbble.com") },
  google: { label: "Google Maps", domains: [/(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/, "maps.app.goo.gl", "goo.gl", "g.page", "g.co", "share.google"], hint: "Your Google Business Profile or Maps link" },
  nextdoor: { label: "Nextdoor", domains: [/(^|\.)nextdoor\.(com|co\.uk|ca|com\.au|de|fr|nl|es|it|se|dk)$/], hint: "Your Nextdoor business page link" },
  houzz: { label: "Houzz", domains: [/(^|\.)houzz\.(com|co\.uk|com\.au|co\.nz|ie|de|fr|it|es|se|dk|jp|in|com\.sg)$/], hint: "Your Houzz profile link" },
  trustpilot: { label: "Trustpilot", domains: ["trustpilot.com"], base: "https://www.trustpilot.com/review/", hint: "yourshop.com or your Trustpilot link" },
  email: { label: "Email", domains: [], hint: "hello@yourname.com" },
  website: { label: "Website", domains: [], hint: "https://yourname.com" },
};

export const SOCIAL_LABELS = Object.fromEntries(
  SOCIAL_PLATFORMS.map((p) => [p, SOCIAL_RULES[p].label])
) as Record<SocialPlatform, string>;

const EMAIL = /^[^\s@<>()",;:?&/\\]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const HANDLE = /^@?[A-Za-z0-9._-]{1,60}$/;
const MAX_LENGTH = 300;

function toWebUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".") || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function hostMatches(platform: SocialPlatform, host: string): boolean {
  const name = host.toLowerCase();
  return SOCIAL_RULES[platform].domains.some((d) =>
    typeof d === "string" ? name === d || name.endsWith(`.${d}`) : d.test(name)
  );
}

const anyPlatformHost = (host: string) => SOCIAL_PLATFORMS.some((p) => hostMatches(p, host));

/** True for input like "instagram.com/name" or "www.shop.com" typed without a scheme. */
function looksLikeAddress(value: string): boolean {
  if (value.startsWith("@") || /\s/.test(value)) return false;
  const host = value.split(/[/?#]/)[0];
  if (!host.includes(".")) return false;
  return (
    value.includes("/") ||
    anyPlatformHost(host) ||
    /^www\./i.test(host) ||
    /\.(com|net|org|co\.uk)$/i.test(host)
  );
}

/** The profile link for a bare handle or number, or null when it is not one. */
/** The Website field takes any domain ("pixeo.pl", "studio.io"), not only the familiar endings. */
function isBareDomain(value: string): boolean {
  return !/\s/.test(value) && /^[^\s/?#@:]+\.(\p{L}{2,}|xn--[a-z0-9-]+)(:\d+)?([/?#]|$)/iu.test(value);
}

function fromHandle(platform: SocialPlatform, value: string): string | null {
  const { base } = SOCIAL_RULES[platform];
  if (!base) return null;
  if (platform === "whatsapp") {
    if (!/^[+\d][\d\s().-]*$/.test(value)) return null;
    // "+44 (0) 7700": the bracketed 0 is only dialled inside the country.
    const digits = value.replace(/\(\s*0\s*\)/g, "").replace(/\D/g, "").replace(/^00/, "");
    // wa.me needs the country code, so a number that starts with 0 cannot work.
    return digits.length >= 8 && digits.length <= 15 && !digits.startsWith("0") ? base + digits : null;
  }
  const prefixed =
    platform === "reddit" ? /^\/?(r|u|user)\/([A-Za-z0-9_-]{2,30})$/i.exec(value)
    : platform === "linkedin" ? /^\/?(company|in|school)\/([A-Za-z0-9._%-]{2,100})$/i.exec(value)
    : null;
  if (prefixed) {
    const [, kind, name] = prefixed;
    return platform === "reddit"
      ? `https://www.reddit.com/${kind.toLowerCase() === "r" ? "r" : "user"}/${name}`
      : `https://www.linkedin.com/${kind.toLowerCase()}/${name}`;
  }
  if (!HANDLE.test(value) || !/[A-Za-z0-9_]/.test(value)) return null;
  const handle = value.replace(/^@/, "");
  if (platform === "bluesky" && !handle.includes(".")) return `${base}${handle}.bsky.social`;
  return base + handle;
}

/**
 * Turn what an owner types (full link, address without https, @handle, phone number or
 * email) into a safe absolute link. An empty url means "remove this link".
 */
export function normaliseSocialUrl(
  platform: SocialPlatform,
  input: string
): { ok: true; url: string } | { ok: false; error: string } {
  const value = input.trim();
  if (!value) return { ok: true, url: "" };

  const { label, base, domains } = SOCIAL_RULES[platform];
  const fail = (why: string) => ({ ok: false as const, error: `${label}: ${why}` });
  const expected =
    platform === "email" ? "enter an email address"
    : platform === "website" ? "enter a web address, such as https://yourname.com"
    : platform === "whatsapp" ? "enter a number with its country code (+44...) or a wa.me link"
    : base ? "enter a profile link or @username"
    : "paste the full link to your page";
  if (value.length > MAX_LENGTH) return fail("that is too long");

  if (platform === "email") {
    const address = value.replace(/^mailto:/i, "");
    return EMAIL.test(address) ? { ok: true, url: `mailto:${address}` } : fail(expected);
  }

  // A Bluesky or Trustpilot name is itself a domain ("yourshop.com"), so only a path or scheme makes it a link.
  const domainIsHandle =
    (platform === "bluesky" || platform === "trustpilot") &&
    !value.includes("/") &&
    !hostMatches(platform, value);

  let link: string | null = null;
  if (/^https?:\/\//i.test(value)) link = value;
  else if (!domainIsHandle && (looksLikeAddress(value) || (platform === "website" && isBareDomain(value)))) link = `https://${value}`;

  if (link) {
    const url = toWebUrl(link);
    if (!url) return fail(expected);
    if (domains.length && !hostMatches(platform, new URL(url).hostname)) {
      return fail(`that link does not go to ${label}`);
    }
    return { ok: true, url };
  }

  const url = fromHandle(platform, value);
  return url ? { ok: true, url } : fail(expected);
}

/** Link target for a stored web address, or null when it is not safe to render. */
export function safeSocialHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return toWebUrl(trimmed);
  return looksLikeAddress(trimmed) ? toWebUrl(`https://${trimmed}`) : null;
}

/**
 * Like safeSocialHref, plus mailto: for Email. Deliberately does not check the domain, so
 * links saved before these rules keep showing.
 */
export function socialHref(platform: SocialPlatform, value: unknown): string | null {
  if (platform === "website" && typeof value === "string" && isBareDomain(value.trim())) {
    return toWebUrl(`https://${value.trim()}`);
  }
  if (platform !== "email") return safeSocialHref(value);
  if (typeof value !== "string") return null;
  const address = value.trim().replace(/^mailto:/i, "");
  return EMAIL.test(address) ? `mailto:${address}` : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function isSocialPlatform(value: unknown): value is SocialPlatform {
  return (SOCIAL_PLATFORMS as readonly unknown[]).includes(value);
}

/** Stored value for a platform. "twitter" is the older key for X. */
function storedValue(record: Record<string, unknown>, platform: SocialPlatform): string {
  const direct = record[platform];
  if (typeof direct === "string" && direct.trim()) return direct;
  if (platform === "x" && typeof record.twitter === "string") return record.twitter;
  return "";
}

/** Every platform in the owner's order; ones they never ordered follow in the usual order. */
export function socialOrder(links: unknown): SocialPlatform[] {
  const saved = asRecord(links)[SOCIAL_ORDER_KEY];
  const chosen = typeof saved === "string" ? saved.split(",").filter(isSocialPlatform) : [];
  return [...new Set<SocialPlatform>([...chosen, ...SOCIAL_PLATFORMS])];
}

/** The links the owner has filled in, as rows for the settings list. */
export function socialRows(links: unknown): Array<{ platform: SocialPlatform; value: string }> {
  const record = asRecord(links);
  return socialOrder(links).flatMap((platform) => {
    const value = storedValue(record, platform);
    if (!value) return [];
    // Owners type a plain address; the mailto: prefix is only how it is stored.
    return [{ platform, value: platform === "email" ? value.replace(/^mailto:/i, "") : value }];
  });
}

/** Renderable links in the owner's order. */
export function listSocialLinks(
  links: unknown
): Array<{ platform: SocialPlatform; label: string; href: string }> {
  const record = asRecord(links);
  return socialOrder(links).flatMap((platform) => {
    const href = socialHref(platform, storedValue(record, platform));
    return href ? [{ platform, label: SOCIAL_LABELS[platform], href }] : [];
  });
}

/**
 * The new social_links value after a save. `incoming` holds only the platforms being
 * changed ("" removes one); everything else stays. A value the owner did not touch is
 * kept as it is, even if it would not pass today's checks.
 */
export function applySocialLinks(
  current: unknown,
  incoming: unknown,
  order?: unknown
): { ok: true; links: Record<string, string> } | { ok: false; error: string } {
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
    return { ok: false, error: "Invalid social links." };
  }
  const stored = asRecord(current);
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(stored)) {
    if (typeof value === "string") next[key] = value;
  }
  const changes = incoming as Record<string, unknown>;
  for (const platform of SOCIAL_PLATFORMS) {
    if (!Object.hasOwn(changes, platform)) continue;
    const value = changes[platform] ?? "";
    if (typeof value !== "string") return { ok: false, error: `Invalid ${SOCIAL_LABELS[platform]} link.` };
    if (value && value === storedValue(stored, platform)) continue;
    const normalised = normaliseSocialUrl(platform, value);
    if (!normalised.ok) return normalised;
    if (normalised.url) next[platform] = normalised.url;
    else delete next[platform];
    if (platform === "x") delete next.twitter;
  }
  if (order !== undefined) {
    if (!Array.isArray(order)) return { ok: false, error: "Invalid social link order." };
    const chosen = [...new Set(order.filter(isSocialPlatform))].filter((p) => storedValue(next, p));
    if (chosen.length) next[SOCIAL_ORDER_KEY] = chosen.join(",");
    else delete next[SOCIAL_ORDER_KEY];
  }
  return { ok: true, links: next };
}

export type SocialRow = { platform: SocialPlatform; value: string };

/** What to tell the owner about a row, or "" when it is fine. Untouched saved values are never flagged. */
export function socialRowError(row: SocialRow, saved: readonly SocialRow[]): string {
  if (saved.some((s) => s.platform === row.platform && s.value === row.value)) return "";
  const result = normaliseSocialUrl(row.platform, row.value);
  return result.ok ? "" : result.error;
}

export function sameSocialRows(a: readonly SocialRow[], b: readonly SocialRow[]): boolean {
  return a.length === b.length && a.every((r, i) => r.platform === b[i].platform && r.value === b[i].value);
}

/** The body that saves the list: removed and emptied networks are sent as "". */
export function socialPayload(saved: readonly SocialRow[], rows: readonly SocialRow[]) {
  return {
    socialLinks: Object.fromEntries([
      ...saved.map((r) => [r.platform, ""]),
      ...rows.map((r) => [r.platform, r.value]),
    ]) as Partial<Record<SocialPlatform, string>>,
    socialOrder: rows.map((r) => r.platform),
  };
}
