/**
 * Website theme contract: the checks every website theme (`websiteOnly: true`) must pass, run by
 * `npm run theme:contract` (and so by theme:check and prebuild). Each rule stands for a bug that
 * was found by hand on Portfolio; NEW_WEBSITE_THEME.md lists them in plain words.
 *
 * Pure apart from the file reader passed in, so tests can feed it a broken theme.
 */
import {
  BLOG_STARTER_LABEL,
  SHOP_ONLY_STARTER_LABELS,
  STARTER_COPY,
  starterLabelsFor,
  starterPageDraft,
} from "@/lib/themes/starterCopy";

/** A default photo must be at least this many pixels on its long side (it is shown up to ~880px wide, 2x screens). */
export const MIN_IMAGE_LONG_SIDE = 1200;

/** Shop words a website never shows its owner or visitors. Code names (store_id, useStorefront) are not text, so they are not scanned. */
export const SHOP_WORDS = /\b(store|stores|storefront|shop|shops|shopper|shoppers|shopping|cart|basket|checkout)\b/i;

/** Editor page keys that only a shop has. */
export const SHOP_PAGE_KEYS = ["product", "products", "cart", "checkout", "collection", "collections", "search", "wishlist", "orders", "success"];

const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)$/i;

export interface WebsiteThemeFiles {
  /** True when a file exists (path relative to the project root). */
  exists(rel: string): boolean;
  /** Text of a file, or null. */
  read(rel: string): string | null;
  /** Pixel size of an image file, or null when it cannot be read. */
  imageSize(rel: string): { width: number; height: number } | null;
  /** Image files shipped for the theme (public/themes/<code>/...), relative to the project root. */
  themeImages: string[];
  /** The theme's own source files (themes/<code>/*.ts(x) and *.css except the definition and live rules), with text. */
  themeSources: Array<{ file: string; text: string }>;
  /** Every file under a folder (relative paths). Without it only `<folder>/page.tsx` is route-checked. */
  list?(relDir: string): string[];
}

type AnyRecord = Record<string, any>;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Every string in a value, with a readable path (labels, help texts, defaults, repeater items). */
function strings(value: unknown, at: string, out: Array<{ at: string; text: string }> = []) {
  if (typeof value === "string") out.push({ at, text: value });
  else if (Array.isArray(value)) value.forEach((v, i) => strings(v, `${at}[${i}]`, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) strings(v, at ? `${at}.${k}` : k, out);
  }
  return out;
}

/** The words a person reads in a field definition: label, help text, placeholder, options and default. */
function fieldTexts(field: AnyRecord, at: string, out: Array<{ at: string; text: string; key: string }> = []) {
  const key = String(field?.key ?? "");
  for (const prop of ["label", "helpText", "placeholder"]) {
    if (typeof field?.[prop] === "string") out.push({ at: `${at}.${key}.${prop}`, text: field[prop], key });
  }
  for (const s of strings(field?.options, `${at}.${key}.options`)) out.push({ ...s, key });
  for (const s of strings(field?.defaultValue, `${at}.${key}`)) out.push({ ...s, key });
  for (const item of field?.itemFields ?? []) fieldTexts(item, `${at}.${key}[]`, out);
  return out;
}

/**
 * The source with comments blanked out (same length and line breaks), so a commented-out call or
 * word does not count. Strings are kept; a quote opened in JSX text ("Don't") closes at the line end.
 */
export function stripComments(source: string): string {
  const out = source.split("");
  let quote = "";
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote || (c === "\n" && quote !== "`")) quote = "";
      continue;
    }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") out[i++] = " ";
    } else if (c === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      const stop = end < 0 ? source.length : end + 2;
      for (; i < stop; i++) if (source[i] !== "\n") out[i] = " ";
      i--;
    }
  }
  return out.join("");
}

/** A line marked `pc-allow: <reason>` is skipped by the wording and link scans. The reason is required. */
const PC_ALLOW = /pc-allow:[ \t]*([^\s*][^\n]*?)[ \t]*(?:\*\/[ \t]*\}?)?[ \t]*\r?$/;

export interface AllowedLine {
  line: number;
  /** The reason written after "pc-allow:", or "" when there is none (which fails the contract). */
  reason: string;
}

/** Every line with a pc-allow marker, with its reason. */
export function allowMarkers(source: string): AllowedLine[] {
  const out: AllowedLine[] = [];
  source.split("\n").forEach((raw, i) => {
    if (!raw.includes("pc-allow:")) return;
    out.push({ line: i + 1, reason: raw.match(PC_ALLOW)?.[1]?.trim() ?? "" });
  });
  return out;
}

const allowedLineSet = (source: string) => new Set(allowMarkers(source).filter((a) => a.reason).map((a) => a.line));

/** Lower-case one-word strings are code (keys, modes) unless they are a shop word, which a visitor could read. */
const codeLikeString = (text: string) =>
  !/\s/.test(text) && (/[./:_#()[\]=]/.test(text) || (/^[a-z][a-zA-Z0-9-]*$/.test(text) && !SHOP_WORDS.test(text)));

/** Text a visitor reads in a source file: JSX text (also when it wraps over lines) and quoted strings, minus comments, imports, class names and code-only strings. */
export function visibleSourceTexts(source: string): Array<{ line: number; text: string }> {
  const out: Array<{ line: number; text: string }> = [];
  const allowed = allowedLineSet(source);
  const code = stripComments(source);
  const lineAt = (index: number) => code.slice(0, index).split("\n").length;
  // JSX text between tags, on one line or wrapped: >Some words< or >\n  Some words\n<
  // The ">" must close a tag (not "=>" or "a > b"), and the text must not look like code.
  for (const m of code.matchAll(/(?<![=\-\s])>([^<>{}]*[A-Za-z][^<>{}]*)</g)) {
    const text = m[1].replace(/\s+/g, " ").trim();
    if (!text || /=|;|&&|\|\||\b(const|let|return|if|function)\b/.test(text)) continue;
    const line = lineAt(m.index! + 1 + m[1].search(/\S/));
    if (!allowed.has(line)) out.push({ line, text });
  }
  code.split("\n").forEach((raw, i) => {
    const line = raw.trim();
    if (!line || /^(import|export \* from)\b/.test(line) || allowed.has(i + 1)) return;
    const texts: string[] = [];
    // Quoted strings, except attribute values that are never shown (className, href, key, id, data-*, style keys).
    for (const m of raw.matchAll(/(\b[\w-]+\s*[=:]\s*)?(["'`])((?:(?!\2)[^\\]|\\.)*)\2/g)) {
      const attr = (m[1] ?? "").replace(/\s*[=:]\s*$/, "");
      if (/^(className|class|href|src|key|id|type|rel|target|role|name|htmlFor|data-[\w-]+|as|variant|tone|mode|code|slug|kind|testid)$/i.test(attr)) continue;
      const text = m[3];
      // Skip code-ish strings: no space and contains . / : _, or a lower-case identifier that is not a shop word.
      if (codeLikeString(text)) continue;
      texts.push(text);
    }
    for (const t of texts) if (t.trim()) out.push({ line: i + 1, text: t.trim() });
  });
  return out;
}

/** Internal page paths in a theme's own code: link("/x"), href="/x", "/x" in a page map. */
export function sourceLinks(source: string): Array<{ line: number; path: string }> {
  const out: Array<{ line: number; path: string }> = [];
  const allowed = allowedLineSet(source);
  stripComments(source).split("\n").forEach((raw, i) => {
    if (allowed.has(i + 1)) return;
    for (const m of raw.matchAll(/(?:\blink\(\s*|\bhref\s*=\s*\{?\s*|\bhref\s*:\s*)["'`](\/[^"'`$]*)["'`]/g)) {
      out.push({ line: i + 1, path: m[1] });
    }
  });
  return out;
}

/** True when an internal path opens a page this website has: home, a theme page or a starter page, or a route under one. */
export function isKnownPagePath(path: string, pageSlugs: ReadonlySet<string>, files: Pick<WebsiteThemeFiles, "exists">): boolean {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "");
  if (clean === "") return true; // "/" or "/#part"
  const [first, ...rest] = clean.replace(/^\//, "").split("/");
  const dir = `app/store/[subdomain]/${first}`;
  // A page of the theme, or a shared site feature with its own route (such as /blog), never a shop route.
  if (SHOP_PAGE_KEYS.includes(first)) return false;
  if (!pageSlugs.has(first) && !files.exists(`${dir}/page.tsx`)) return false;
  if (rest.length === 0) return true;
  // A deeper address (/work/<project>, /blog/<post>, /blog/category/<name>) needs a route that takes it.
  if (rest.length === 1) {
    return ["[project]", "[slug]", rest[0]].some((d) => files.exists(`${dir}/${d}/page.tsx`));
  }
  return rest.length === 2 && files.exists(`${dir}/${rest[0]}/[${rest[0]}]/page.tsx`);
}

/** Pixel size from the start of a JPEG, PNG or WebP file, or null. */
export function imageSizeFromBytes(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1];
  const u32 = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const le16 = (i: number) => b[i] | (b[i + 1] << 8);
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { width: u32(16), height: u32(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) { i += marker === 0xff ? 1 : 2; continue; }
      const len = u16(i + 2);
      // Start-of-frame markers (not DHT C4, JPG C8, DAC CC) hold height then width.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: u16(i + 7), height: u16(i + 5) };
      }
      i += 2 + len;
    }
    return null;
  }
  const tag = (i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  if (b.length > 30 && tag(0) === "RIFF" && tag(8) === "WEBP") {
    const kind = tag(12);
    if (kind === "VP8X") return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (kind === "VP8 ") return { width: le16(26) & 0x3fff, height: le16(28) & 0x3fff };
    if (kind === "VP8L") {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  return null;
}

/**
 * False only for a route that cannot show anything: it calls notFound() or a redirect, has no
 * JSX-like tag, no arrow function and never returns a value (the [slug]/[...rest] catch-all).
 * Anything else counts as drawing a page, so a doubtful file is checked, never skipped.
 */
function rendersPage(src: string): boolean {
  const endsOnly = /\b(notFound|redirect|permanentRedirect)\s*\(/.test(src);
  const returnsValue = /\breturn\b\s*(?!(?:null|undefined|notFound|redirect|permanentRedirect)\b|[;}])\S/.test(src);
  const hasTag = /<\/?[A-Za-z]/.test(src);
  const hasArrow = /=>/.test(src);
  return !endsOnly || returnsValue || hasTag || hasArrow;
}

/** Every pc-allow line in the theme's code, for theme:contract to print; lines without a reason fail. */
export function allowedSourceLines(files: Pick<WebsiteThemeFiles, "themeSources">): Array<AllowedLine & { file: string }> {
  return files.themeSources.flatMap((f) => allowMarkers(f.text).map((a) => ({ ...a, file: f.file })));
}

/**
 * Lists that stay empty on purpose: the demo and a new website show no invented staff
 * (tests/demo-matches-new-site.test.ts proves they are empty), so the owner adds real people.
 */
const NO_INVENTED_PEOPLE: Record<string, string[]> = {
  fold: ["about_team.members"],
  plumber: ["about_page.team"],
};

export function validateWebsiteTheme(def: AnyRecord, files: WebsiteThemeFiles): string[] {
  const code = String(def?.code ?? "?");
  const issues: string[] = [];
  const fail = (rule: string, msg: string) => issues.push(`${code}: [website/${rule}] ${msg}`);
  if (!def?.websiteOnly) return issues;

  const sections: AnyRecord[] = Array.isArray(def.editableSections) ? def.editableSections : [];
  const editorPages: AnyRecord[] = Array.isArray(def.editorPages) ? def.editorPages : [];
  const pageKeys = editorPages.map((p) => String(p?.key ?? ""));
  const starter: string[] = Array.isArray(def.starterPages) ? def.starterPages.map(String) : [];
  const header = sections.find((s) => s?.type === "header" || s?.id === "header");
  const allSource = files.themeSources.map((f) => f.text).join("\n");

  // 1. Editor page tabs and starter pages: every page is made, published and in the menu.
  if (!pageKeys.includes("home")) fail("pages", `editorPages must list the page tabs, starting with { key: "home" }`);
  if (!def.publishStarterPages) fail("starter-published", "publishStarterPages must be true, or a fresh website shows its pages as drafts (404, missing from the menu)");
  for (const key of pageKeys) {
    if (SHOP_PAGE_KEYS.includes(key)) fail("shop-tab", `editor page "${key}" is a shop page; a website has none`);
  }
  for (const key of pageKeys.filter((k) => k && k !== "home" && !SHOP_PAGE_KEYS.includes(k))) {
    const label = starter.find((l) => STARTER_COPY[l]?.slug === key);
    if (!label) {
      fail("starter-missing", `page "${key}" has no starter page: add its label to starterPages (and starter text in lib/themes/starterCopy.ts)`);
      continue;
    }
    const field = `nav${cap(key)}`;
    const navField = (header?.fields ?? []).find((f: AnyRecord) => f?.key === field);
    if (!navField || typeof navField.defaultValue !== "string" || !navField.defaultValue.trim()) {
      fail("starter-menu", `page "${key}" is not in the menu: the header needs a "${field}" field with a default label`);
    } else if (!new RegExp(`\\b${field}\\b`).test(allSource)) {
      fail("starter-menu", `page "${key}" is not in the menu: the header code never reads "${field}"`);
    }
  }
  // The Blog page: every website theme has it, added by the platform only on plans with the blog
  // (lib/themes/starterPages.ts withBlogPage). The theme lists it nowhere, but its menu must be able
  // to show it: a "navBlog" field with a default label that the header code reads.
  if (starter.includes(BLOG_STARTER_LABEL)) {
    fail("blog-page", `starterPages must not list "${BLOG_STARTER_LABEL}": the platform adds it, and only on plans with the blog`);
  }
  const blogField = (header?.fields ?? []).find((f: AnyRecord) => f?.key === "navBlog");
  if (!blogField || typeof blogField.defaultValue !== "string" || !blogField.defaultValue.trim()) {
    fail("blog-menu", `the header needs a "navBlog" field with a default label, so the Blog page can be in the menu on plans with the blog`);
  } else if (!/\bnavBlog\b/.test(allSource)) {
    fail("blog-menu", `the header code never reads "navBlog", so the Blog page never shows in the menu`);
  }

  // Latest posts (founder, 15 Dec 2026: "part of the building process"): every website theme has a
  // "Latest posts" part in its Home list, with a heading, a typed number of posts (1 to 12), the
  // choice between newest first and hand-picked posts, and a show or hide switch. It is drawn only
  // through the shared rule (latestPostsView in lib/blog/latestPosts.ts), which shows published
  // posts only and only on plans with the blog.
  const latest = sections.find((s) => s?.id === "latest_posts");
  if (!latest) {
    fail("latest-posts", `the Home list needs a "latest_posts" part (heading, number of posts, show or hide), drawn only when the plan has the blog. Copy it from Groundwork`);
  } else {
    const fields: AnyRecord[] = Array.isArray(latest.fields) ? latest.fields : [];
    const field = (key: string) => fields.find((f) => f?.key === key);
    if (latest.supportsToggle === false) fail("latest-posts", `the "latest_posts" part must have a show or hide switch (supportsToggle)`);
    if (!Array.isArray(latest.pages) || !latest.pages.includes("home")) fail("latest-posts", `the "latest_posts" part must belong to the Home page (pages: ["home"])`);
    if (field("title")?.type !== "text") fail("latest-posts", `the "latest_posts" part needs a "title" text field (its heading)`);
    const limit = field("limit");
    if (limit?.type !== "number" || limit.min !== 1 || limit.max !== 12) {
      fail("latest-posts", `the "latest_posts" part needs a "limit" number field from 1 to 12 (min 1, max 12) for how many posts show`);
    }
    const order = field("order");
    const orderValues = (order?.options ?? []).map((o: AnyRecord) => o?.value).sort().join(",");
    if (order?.type !== "select" || orderValues !== "chosen,newest") {
      fail("latest-posts", `the "latest_posts" part needs an "order" choice with "newest" and "chosen"`);
    }
    if (field("chosen")?.type !== "post_multi") fail("latest-posts", `the "latest_posts" part needs a "chosen" post_multi field, so the owner can pick and order posts`);
    if (!/\blatestPostsView\b/.test(allSource)) {
      fail("latest-posts", `the theme code never draws "latest_posts" through latestPostsView, so it could show on a plan without the blog or show drafts`);
    }
  }

  // Every route that draws a page (the page's own folder, its child routes such as work/[project],
  // the [slug] route and its catch-all) must hide a draft the same way: one shared rule, so the
  // menu and the address always agree. A route that only redirects or 404s draws nothing.
  const routeDirs = [
    ...pageKeys.filter((k) => k && k !== "home" && !SHOP_PAGE_KEYS.includes(k)).map((k) => `app/store/[subdomain]/${k}`),
    "app/store/[subdomain]/[slug]",
  ];
  for (const dir of routeDirs) {
    const routes = files.list ? files.list(dir).filter((f) => /\/page\.tsx$/.test(f)) : [`${dir}/page.tsx`];
    for (const route of routes.sort()) {
      const raw = files.read(route);
      if (raw === null) continue;
      const src = stripComments(raw);
      if (!rendersPage(src)) continue;
      if (!/\b(applyPageVisibility|pageIsVisible)\s*\(/.test(src)) {
        fail("route-gate", `${route} shows the page without the shared draft rule (applyPageVisibility or pageIsVisible), so it disagrees with the menu`);
      }
    }
  }

  const { labels } = starterLabelsFor(def);
  for (const label of starter) {
    if (!STARTER_COPY[label]) {
      fail("starter-missing", `starter page "${label}" has no starter text in lib/themes/starterCopy.ts`);
      continue;
    }
    if (SHOP_ONLY_STARTER_LABELS.includes(label)) {
      fail("shop-page", `starter page "${label}" is shop-only; a website must not create it`);
      continue;
    }
    const draft = starterPageDraft(label, { name: "Sample Studio", contact_email: "hello@example.com" }, Boolean(def.publishStarterPages), true);
    if (!draft || draft.draft) {
      fail("starter-published", `starter page "${label}" is created as an unpublished draft (give it liveBody text and set publishStarterPages)`);
    } else if (SHOP_WORDS.test(draft.content)) {
      fail("shop-words", `starter page "${label}" text says "${draft.content.match(SHOP_WORDS)![0]}"`);
    }
  }
  for (const label of labels) {
    if (SHOP_ONLY_STARTER_LABELS.includes(label)) fail("shop-page", `applying the theme would create the shop-only page "${label}"`);
  }

  // 2. Shop wording in everything the owner and visitors read.
  for (const a of allowedSourceLines(files)) {
    if (!a.reason) fail("pc-allow", `${a.file}:${a.line} has "pc-allow:" with no reason (write why the line is not shown, e.g. // pc-allow: code name)`);
  }
  // The theme picker reads the name and description; uiStrings are words visitors read.
  for (const t of [
    { at: "name", text: String(def.name ?? "") },
    { at: "description", text: String(def.description ?? "") },
    ...strings(def.uiStrings, "uiStrings"),
  ]) {
    const m = t.text.match(SHOP_WORDS);
    if (m) fail("shop-words", `theme ${t.at} says "${m[0]}": "${t.text.slice(0, 80)}"`);
  }
  for (const p of editorPages) {
    if (SHOP_WORDS.test(String(p?.label ?? ""))) fail("shop-words", `editor tab "${p.label}" uses shop wording`);
  }
  const looks = def.buttonLooks ?? {};
  for (const [name, look] of Object.entries(looks as AnyRecord)) {
    if (typeof look?.hint === "string" && SHOP_WORDS.test(look.hint)) fail("shop-words", `buttonLooks.${name}.hint says "${look.hint.match(SHOP_WORDS)![0]}"`);
  }
  for (const s of sections) {
    const at = String(s?.id ?? "?");
    if (SHOP_WORDS.test(String(s?.label ?? ""))) fail("shop-words", `part "${at}" label "${s.label}" uses shop wording`);
    for (const f of s?.fields ?? []) {
      for (const t of fieldTexts(f, at)) {
        if (IMAGE_EXT.test(t.text) || /^(https?:|mailto:|tel:|\/)/.test(t.text)) continue;
        const m = t.text.match(SHOP_WORDS);
        if (m) fail("shop-words", `${t.at} says "${m[0]}": "${t.text.slice(0, 80)}"`);
      }
    }
  }
  for (const f of files.themeSources) {
    if (f.file.endsWith(".css")) {
      // CSS can put words on screen too: content: "Visit the shop".
      const allowed = allowedLineSet(f.text);
      const css = stripComments(f.text);
      for (const m of css.matchAll(/(?<![-\w])content\s*:\s*(["'])((?:(?!\1)[^\\]|\\.)*)\1/g)) {
        const line = css.slice(0, m.index).split("\n").length;
        const w = m[2].match(SHOP_WORDS);
        if (w && !allowed.has(line)) fail("shop-words", `${f.file}:${line} CSS content shows "${w[0]}": "${m[2].slice(0, 80)}"`);
      }
      continue;
    }
    for (const t of visibleSourceTexts(f.text)) {
      const m = t.text.match(SHOP_WORDS);
      if (m) fail("shop-words", `${f.file}:${t.line} shows "${m[0]}": "${t.text.slice(0, 80)}" (mark a line that is not shown with // pc-allow: <reason>)`);
    }
  }

  // 3. Sample data in every part, and button colour settings.
  for (const s of sections) {
    if (s?.id === "announcement_bar") continue;
    const values = (s?.fields ?? []).map((f: AnyRecord) => f?.defaultValue);
    const filled = values.some((v: unknown) => (typeof v === "string" ? v.trim() !== "" : Array.isArray(v) ? v.length > 0 : false));
    if (!filled) fail("sample-data", `part "${s?.id}" has no sample content (every part ships its demo words and photos as defaults)`);
    for (const f of s?.fields ?? []) {
      const emptyByDesign = (NO_INVENTED_PEOPLE[code] ?? []).includes(`${s?.id}.${f?.key}`);
      if (f?.type === "repeater" && !emptyByDesign && (!Array.isArray(f.defaultValue) || f.defaultValue.length === 0)) {
        fail("sample-data", `part "${s?.id}" list "${f.key}" has no sample items`);
      }
    }
  }
  const tokenKeys = new Set((def.editableTokens ?? []).map((t: AnyRecord) => String(t?.key)));
  for (const name of ["main", "second"]) {
    const look = (looks as AnyRecord)[name];
    if (!look) {
      fail("buttons", `buttonLooks.${name} is missing (which colours the ${name} buttons use)`);
      continue;
    }
    for (const part of ["fill", "text"]) {
      if (!tokenKeys.has(String(look[part]))) fail("buttons", `buttonLooks.${name}.${part} "${look[part]}" is not one of the theme's colours`);
    }
  }
  const sourceAll = files.themeSources.map((f) => f.text).join("\n");
  if (!/buttonColourProps|buttonColourStyle|--pc-btn2?-bg/.test(sourceAll)) {
    fail("buttons", "no button reads the owner's button colours (use buttonColourProps from lib/themes/buttonColours.ts)");
  }

  // 4. Photos: every default image exists and is sharp enough.
  const pageSlugs = new Set<string>([...pageKeys, ...starter.map((l) => STARTER_COPY[l]?.slug).filter(Boolean)]);
  const imagePaths = new Set<string>(
    files.themeImages.filter((p) => !/\/preview(?:\.png|-thumb\.webp)$/.test(p))
  );
  for (const s of sections) {
    for (const t of strings((s?.fields ?? []).map((f: AnyRecord) => ({ [f?.key]: f?.defaultValue })), String(s?.id))) {
      if (t.text.startsWith("/") && IMAGE_EXT.test(t.text)) imagePaths.add(`public${t.text}`);
    }
  }
  for (const rel of [...imagePaths].sort()) {
    if (!files.exists(rel)) {
      fail("images", `${rel} is missing`);
      continue;
    }
    const size = files.imageSize(rel);
    if (!size) fail("images", `${rel}: size could not be read (use JPEG, PNG or WebP)`);
    else if (Math.max(size.width, size.height) < MIN_IMAGE_LONG_SIDE) {
      fail("images", `${rel} is ${size.width}x${size.height}; default photos need at least ${MIN_IMAGE_LONG_SIDE}px on the long side`);
    }
  }

  // 5. Links: every internal link in the defaults and the theme's code opens a page that exists.
  for (const s of sections) {
    for (const f of s?.fields ?? []) {
      for (const t of strings(f?.defaultValue, `${s?.id}.${f?.key}`)) {
        const v = t.text.trim();
        if (!v.startsWith("/") || v.startsWith("//") || IMAGE_EXT.test(v) || /^\/(themes|images|fonts)\//.test(v)) continue;
        if (!isKnownPagePath(v, pageSlugs, files)) fail("links", `${t.at} links to "${v}", which is not a page of this website`);
      }
    }
  }
  for (const f of files.themeSources) {
    for (const l of sourceLinks(f.text)) {
      if (!isKnownPagePath(l.path, pageSlugs, files)) fail("links", `${f.file}:${l.line} links to "${l.path}", which is not a page of this website`);
    }
  }

  return issues;
}
