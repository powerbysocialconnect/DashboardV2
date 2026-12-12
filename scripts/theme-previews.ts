/**
 * PixeoCommerce theme picker screenshots.
 *
 *   npm run theme:previews                  # all themes, starts its own dev server
 *   npm run theme:previews -- --only core   # one theme
 *   npm run theme:previews -- --base http://localhost:3000   # use a server that is already running
 *
 * For each theme it opens `/theme-preview/<code>?page=home&showcase=1` (the theme's own demo brand
 * and photos from `themes/<code>/showcase.ts`), takes a viewport screenshot of exactly 1600x1000
 * (1440x900 viewport at deviceScaleFactor 1600/1440), keeps it under 600 KB, and writes the same
 * bytes to `themes/<code>/preview.png` and `public/themes/<code>/preview.png`.
 *
 * The preview route is dev/admin only, so this runs against `next dev` and hides the Next.js dev
 * badge. `theme:check` validates the result (identical copies, 1600x1000, <= 600 KB).
 */

import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const ROOT = process.cwd();
const WIDTH = 1600;
const HEIGHT = 1000;
const MAX_BYTES = 600 * 1024;
const PORT = 3210;

function argValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
}

function themeCodes(): string[] {
  return fs
    .readdirSync(path.join(ROOT, "themes"), { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(ROOT, "themes", e.name, "showcase.ts")))
    .map((e) => e.name)
    .sort();
}

async function waitForServer(base: string, child: ChildProcess | null): Promise<void> {
  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) throw new Error("dev server exited early");
    try {
      const res = await fetch(`${base}/theme-preview/core?page=home`);
      if (res.status === 200) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("dev server did not become ready");
}

async function compress(png: Buffer): Promise<Buffer> {
  const meta = await sharp(png).metadata();
  let buf = png;
  if (meta.width !== WIDTH || meta.height !== HEIGHT) {
    buf = await sharp(png).resize(WIDTH, HEIGHT, { fit: "fill" }).png().toBuffer();
  }
  let best = await sharp(buf).png({ compressionLevel: 9, effort: 10 }).toBuffer();
  if (best.length <= MAX_BYTES) return best;
  for (const quality of [100, 95, 90, 85, 80, 70, 60]) {
    best = await sharp(buf)
      .png({ palette: true, quality, compressionLevel: 9, effort: 10 })
      .toBuffer();
    if (best.length <= MAX_BYTES) return best;
  }
  throw new Error(`could not get preview under ${MAX_BYTES} bytes (got ${best.length})`);
}

async function main() {
  const only = argValue("--only");
  const baseArg = argValue("--base");
  const codes = themeCodes().filter((c) => !only || c === only);
  if (codes.length === 0) throw new Error(only ? `no showcase for theme "${only}"` : "no showcase.ts files found");

  let server: ChildProcess | null = null;
  const base = baseArg ?? `http://127.0.0.1:${PORT}`;
  if (!baseArg) {
    console.log(`[theme:previews] starting next dev on ${base} ...`);
    server = spawn("npx", ["next", "dev", "-H", "127.0.0.1", "-p", String(PORT)], {
      cwd: ROOT,
      shell: process.platform === "win32",
      stdio: "ignore",
    });
  }

  const browser = await chromium.launch();
  try {
    await waitForServer(base, server);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: WIDTH / 1440,
      reducedMotion: "reduce",
    });
    for (const code of codes) {
      const page = await context.newPage();
      await page.goto(`${base}/theme-preview/${code}?page=home&showcase=1`, { waitUntil: "networkidle" });
      await page.addStyleTag({
        content: "nextjs-portal, [data-nextjs-dev-tools-button] { display: none !important; }",
      });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          Array.from(document.images).map((img) =>
            img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = () => r(null); })
          )
        );
      });
      await page.waitForTimeout(500);
      const shot = await page.screenshot({ type: "png" });
      await page.close();

      const out = await compress(shot);
      fs.writeFileSync(path.join(ROOT, "themes", code, "preview.png"), out);
      fs.mkdirSync(path.join(ROOT, "public", "themes", code), { recursive: true });
      fs.writeFileSync(path.join(ROOT, "public", "themes", code, "preview.png"), out);
      console.log(`[theme:previews] ${code}: ${WIDTH}x${HEIGHT}, ${Math.round(out.length / 1024)} KB`);
    }
    await context.close();
  } finally {
    await browser.close();
    if (server && server.pid) {
      if (process.platform === "win32") {
        spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
      } else {
        server.kill("SIGTERM");
      }
    }
  }
}

main().catch((err) => {
  console.error(`[theme:previews] ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
