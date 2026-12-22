import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/** Ad blockers hide elements whose class or id looks like an ad ("pc-ad" is on EasyList), which blanked the whole dashboard. */
const AD_LIKE = /(?:^|-)(?:ad|ads|advert|adverts|banner-ad|sponsor)(?:-|$)/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : /\.(tsx|css)$/.test(entry.name) ? [path] : [];
  });
}

test("stall dashboard class names do not look like ads", () => {
  const found = [...files("components/stalls"), ...files("app/dashboard/stall")].flatMap((path) =>
    [...readFileSync(path, "utf8").matchAll(/(?<![\w-])pc-[a-z0-9-]+/g)]
      .filter(([name]) => AD_LIKE.test(name))
      .map(([name]) => `${path}: ${name}`)
  );
  assert.deepEqual([...new Set(found)], []);
});
