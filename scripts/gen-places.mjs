// Builds lib/stalls/places/cities.json from the GeoNames cities5000 dump.
// Usage: STALL_ENABLE_CA_AU=true node --experimental-strip-types scripts/gen-places.mjs <dir with cities5000.txt and admin1CodesASCII.txt>
// Data: GeoNames (https://www.geonames.org), licensed CC-BY 4.0. See lib/stalls/places/ATTRIBUTION.md.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sellableStallCountryCodes } from "../lib/stalls/currencies.ts";

// Only countries a stall can sell from (the flag above also keeps CA/AU ready for when they launch).
const keep = new Set(sellableStallCountryCodes());

const dir = process.argv[2];
if (!dir) throw new Error("Pass the folder that holds cities5000.txt and admin1CodesASCII.txt");

const admin = new Map();
for (const line of readFileSync(join(dir, "admin1CodesASCII.txt"), "utf8").split("\n")) {
  const [code, name] = line.split("\t");
  if (code && name) admin.set(code, name);
}

const out = {};
for (const line of readFileSync(join(dir, "cities5000.txt"), "utf8").split("\n")) {
  if (!line) continue;
  const c = line.split("\t");
  const [, name, ascii, , , , , , cc, , a1] = c;
  const population = Number(c[14]) || 0;
  if (!cc || !name || !keep.has(cc)) continue;
  // City districts such as "Lyon 03" or "Paris 15" are not places a seller lives in.
  if (/ \d{1,2}$/.test(name)) continue;
  const region = admin.get(`${cc}.${a1}`) || "";
  const row = [name, region && region !== name ? region : "", population];
  if (ascii && ascii !== name) row.push(ascii);
  (out[cc] ||= []).push(row);
}
for (const cc of Object.keys(out)) out[cc].sort((a, b) => b[2] - a[2]);
writeFileSync(
  new URL("../lib/stalls/places/cities.json", import.meta.url),
  JSON.stringify(out)
);
console.log(Object.keys(out).length, "countries");
