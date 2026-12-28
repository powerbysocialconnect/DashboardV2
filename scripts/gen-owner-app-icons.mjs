// Builds the owner dashboard home screen icons from the sharp brand mark (public/pimain2.png, 771x681).
// Run once after the mark changes: node scripts/gen-owner-app-icons.mjs
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "public", "pimain2.png");
const out = (name) => path.join(root, "public", "owner-app", name);
const BG = { r: 250, g: 246, b: 238, alpha: 1 };

// markWidth is the share of the icon the mark may take. Maskable icons keep the mark inside the 80% centre circle.
async function icon(size, markWidth, name, { flatten = true } = {}) {
  const w = Math.round(size * markWidth);
  const mark = await sharp(source).resize({ width: w, kernel: "lanczos3" }).png().toBuffer();
  let img = sharp({ create: { width: size, height: size, channels: 4, background: BG } }).composite([
    { input: mark, gravity: "centre" },
  ]);
  if (flatten) img = img.flatten({ background: BG });
  await img.png({ compressionLevel: 9 }).toFile(out(name));
  console.log("wrote", name, size);
}

await icon(192, 0.74, "icon-192.png");
await icon(512, 0.74, "icon-512.png");
await icon(512, 0.58, "icon-maskable-512.png");
await icon(180, 0.7, "apple-touch-icon.png");
