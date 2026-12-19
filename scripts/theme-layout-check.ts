/**
 * Website theme layout check (local only).
 *
 *   npm run theme:layout -- --theme portfolio                  # every editor page, demo content, long name
 *   npm run theme:layout -- --theme portfolio --site nina      # a real local website (http://nina.localhost:<port>)
 *   npm run theme:layout -- --selftest                         # a broken sample page: every check must fail
 *
 * Options: --base http://localhost:3000 (a local dev server; anything else is refused),
 *          --name "<website name>" (the long name put in the header), --widths 320,390,768,1440.
 *
 * At each width, on each page:
 *   1. no sideways scroll (the page is never wider than the screen);
 *   2. the header fits and its menu stays reachable: either every menu link is on screen, or the
 *      menu button is (a long website name must never push it off);
 *   3. on phones (under 600px), every link and button is at least 44px tall, and an icon-only one
 *      also 44px wide. Links inside a sentence are allowed (they are part of the text, WCAG 2.5.8 "inline").
 * Exits 1 when a check fails. Never point this at a live or Vercel address.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const args = process.argv.slice(2);
const opt = (name: string, fallback = "") => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : fallback;
};
const flag = (name: string) => args.includes(`--${name}`);

const BASE = opt("base", "http://localhost:3000").replace(/\/+$/, "");
const THEME = opt("theme", "groundwork");
const SITE = opt("site").toLowerCase();
const LONG_NAME = opt("name", "Northbrook Architecture and Interior Design Studio");
const WIDTHS = opt("widths", "320,390,768,1440").split(",").map(Number).filter((n) => n > 0);
const PHONE_MAX = 600;
const MIN_TAP = 44;

function assertLocal(url: string) {
  const host = new URL(url).hostname;
  if (!(host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost"))) {
    console.error(`theme:layout only runs against a local server (localhost / 127.0.0.1), not ${host}.`);
    process.exit(2);
  }
}

/** Reads the definition's page keys and header name fields without importing the app. */
function themeInfo(code: string): { pages: string[]; nameFields: string[]; website: boolean } {
  const file = path.join(process.cwd(), "themes", code, "definition.ts");
  if (!fs.existsSync(file)) {
    console.error(`No theme "${code}" (themes/${code}/definition.ts)`);
    process.exit(2);
  }
  const src = fs.readFileSync(file, "utf8");
  const block = src.match(/editorPages\s*:\s*\[([\s\S]*?)\]/)?.[1] ?? "";
  const pages = [...block.matchAll(/key\s*:\s*["']([\w-]+)["']/g)].map((m) => m[1]);
  // The header's name field(s): the website name shown top left.
  const nameFields = [...src.matchAll(/["'](brandName|logoText|siteName)["']/g)].map((m) => m[1]);
  return { pages: pages.length ? pages : ["home"], nameFields: [...new Set(nameFields)], website: /websiteOnly\s*:\s*true/.test(src) };
}

interface Finding { check: string; detail: string }

/** Runs in the page: measures the three rules. */
async function measure(page: Page, phone: boolean): Promise<Finding[]> {
  return page.evaluate(
    ({ phone, MIN_TAP }) => {
      const out: { check: string; detail: string }[] = [];
      const vw = document.documentElement.clientWidth;
      const describe = (el: Element) => {
        const text = (el.getAttribute("aria-label") || (el as HTMLElement).innerText || el.getAttribute("href") || el.tagName).trim().replace(/\s+/g, " ");
        return `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/)[0] : ""} "${text.slice(0, 40)}"`;
      };
      const shown = (el: Element) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        for (let n: Element | null = el; n; n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
          if (n.getAttribute("aria-hidden") === "true" || n.hasAttribute("inert")) return false;
        }
        return true;
      };

      // 1. Sideways scroll.
      const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
      if (sw > vw + 1) {
        const wide = [...document.body.querySelectorAll("*")]
          .filter((el) => shown(el) && el.getBoundingClientRect().right > vw + 1)
          .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)
          .slice(0, 2)
          .map((el) => `${describe(el)} ends at ${Math.round(el.getBoundingClientRect().right)}px`);
        out.push({ check: "no-sideways-scroll", detail: `page is ${sw}px wide on a ${vw}px screen; ${wide.join("; ")}` });
      }

      // 2. Header and menu.
      const header = document.querySelector("header");
      if (!header) out.push({ check: "menu", detail: "no <header> found" });
      else {
        if (header.scrollWidth > header.clientWidth + 1) {
          out.push({ check: "menu", detail: `header content is ${header.scrollWidth}px in a ${header.clientWidth}px header` });
        }
        const inView = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.left >= -1 && r.right <= vw + 1;
        };
        const button = [...header.querySelectorAll("button, [role=button]")].find(
          (b) => shown(b) && /menu/i.test(b.getAttribute("aria-label") || (b as HTMLElement).innerText || "")
        );
        const links = [...header.querySelectorAll("nav a")].filter(shown);
        const linksFit = links.length > 0 && links.every(inView);
        if (button) {
          if (!inView(button)) out.push({ check: "menu", detail: `menu button is off screen (${Math.round(button.getBoundingClientRect().left)}-${Math.round(button.getBoundingClientRect().right)}px of ${vw}px)` });
        } else if (!linksFit) {
          out.push({ check: "menu", detail: links.length ? "menu links run off screen and there is no menu button" : "no menu links and no menu button" });
        }
        const brand = header.querySelector("a");
        if (brand && shown(brand) && brand.getBoundingClientRect().right > vw + 1) {
          out.push({ check: "menu", detail: `website name runs off screen (${Math.round(brand.getBoundingClientRect().right)}px)` });
        }
      }

      // 3. Tap targets on phones.
      if (phone) {
        const inSentence = (el: Element) => {
          if (el.tagName !== "A") return false;
          const p = el.parentElement;
          if (!p) return false;
          const own = (p.textContent || "").replace(el.textContent || "", "").trim();
          return own.length > 20 && getComputedStyle(el).display === "inline";
        };
        const seen = new Set<string>();
        for (const el of document.querySelectorAll("a[href], button, [role=button], input:not([type=hidden]), select, textarea, summary")) {
          if (!shown(el) || inSentence(el)) continue;
          // Every target is at least 44px tall. An icon-only target (no words) is also at least 44px wide;
          // a target with words is as wide as its words, and its 44px height keeps it easy to hit.
          const r = el.getBoundingClientRect();
          const hasWords = /[A-Za-z0-9]/.test((el as HTMLElement).innerText || "");
          if (r.height >= MIN_TAP && (hasWords || r.width >= MIN_TAP)) continue;
          const d = `${describe(el)} is ${Math.round(r.width)}x${Math.round(r.height)}px`;
          if (seen.has(d)) continue;
          seen.add(d);
          out.push({ check: "tap-44", detail: d });
        }
      }
      return out;
    },
    { phone, MIN_TAP }
  );
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => (document as any).fonts?.ready).catch(() => {});
  // Let resize observers (header fit) run.
  await page.waitForTimeout(400);
}

const SELFTEST_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;font:16px system-ui}header{display:flex;gap:16px;align-items:center;padding:12px;white-space:nowrap}
.wide{width:900px;height:40px;background:#ddd}.tiny{display:inline-block;height:25px;line-height:25px}
</style></head><body><header><a href="/">A Very Long Website Name That Never Wraps At All</a><nav><a href="/about">About</a><a href="/work">Work</a></nav>
<button aria-label="Open menu" style="width:46px;height:46px">=</button></header>
<main><div class="wide"></div><p><a class="tiny" href="mailto:hi@example.com">hi@example.com</a></p></main></body></html>`;

async function main() {
  const selftest = flag("selftest");
  const info = selftest ? { pages: ["home"], nameFields: [], website: true } : themeInfo(THEME);
  if (!selftest && !info.website) console.warn(`Note: ${THEME} is not a website theme; checking it anyway.`);

  const url = (key: string): string => {
    if (selftest) return `${BASE}/__theme-layout-selftest`;
    if (SITE) {
      const u = new URL(BASE);
      return `${u.protocol}//${SITE}.localhost${u.port ? `:${u.port}` : ""}${key === "home" ? "/" : `/${key}`}`;
    }
    const sp = new URLSearchParams();
    if (key !== "home") sp.set("pf", key);
    if (info.nameFields.length) {
      const header: Record<string, string> = {};
      for (const f of info.nameFields) header[f] = LONG_NAME;
      sp.set("sections", Buffer.from(JSON.stringify({ header })).toString("base64"));
    }
    return `${BASE}/theme-preview/${THEME}?${sp}`;
  };
  assertLocal(url("home"));

  const browser = await chromium.launch();
  let failures = 0;
  const rows: string[] = [];
  try {
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width, height: width < PHONE_MAX ? 844 : 900 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      if (selftest) await page.route("**/__theme-layout-selftest", (r) => r.fulfill({ contentType: "text/html", body: SELFTEST_HTML }));
      for (const key of info.pages) {
        const target = url(key);
        // A busy machine can drop a load (ERR_INSUFFICIENT_RESOURCES); try up to three times.
        let res = null;
        for (let attempt = 1; attempt <= 3 && !res; attempt++) {
          res = await page.goto(target, { waitUntil: "domcontentloaded", timeout: 90000 }).catch(async (err) => {
            if (attempt === 3) console.error(`  ${target}: ${String(err?.message ?? err).split("\n")[0]}`);
            await new Promise((r) => setTimeout(r, 2000 * attempt));
            return null;
          });
        }
        if (!res || res.status() >= 400) {
          failures++;
          rows.push(`FAIL ${String(width).padStart(4)}  ${key.padEnd(9)} page did not load (${res?.status() ?? "no answer"}) ${target}`);
          continue;
        }
        await settle(page);
        const found = await measure(page, width < PHONE_MAX);
        const byCheck = (c: string) => found.filter((f) => f.check === c);
        const status = (c: string) => (byCheck(c).length ? `${c} x${byCheck(c).length}` : `${c} ok`);
        failures += found.length ? 1 : 0;
        rows.push(
          `${found.length ? "FAIL" : "pass"} ${String(width).padStart(4)}  ${key.padEnd(9)} ` +
            ["no-sideways-scroll", "menu", ...(width < PHONE_MAX ? ["tap-44"] : [])].map(status).join(", ")
        );
        for (const f of found.slice(0, 6)) rows.push(`       - ${f.check}: ${f.detail}`);
        if (found.length > 6) rows.push(`       - ... and ${found.length - 6} more`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }

  const what = selftest ? "broken sample page" : SITE ? `website ${SITE} (${THEME})` : `${THEME} preview, name "${LONG_NAME}"`;
  console.log(`theme:layout ${what} at ${WIDTHS.join("/")}px, ${info.pages.length} page(s)`);
  for (const r of rows) console.log(r);
  if (selftest) {
    const all = rows.join("\n");
    const caught = ["no-sideways-scroll x", "menu x", "tap-44 x"].filter((c) => all.includes(c));
    console.log(`selftest: ${caught.length}/3 checks caught the broken sample`);
    process.exit(caught.length === 3 ? 0 : 1);
  }
  console.log(failures ? `theme:layout FAILED (${failures} page/width combinations)` : "theme:layout passed");
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
