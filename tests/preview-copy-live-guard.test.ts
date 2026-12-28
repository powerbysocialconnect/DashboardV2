import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const SCRIPT = path.resolve("scripts/preview-copy-live.ts");
const OLD_SCRIPT = path.resolve("scripts/copy-live-to-test.ts");

function runScript(args: string[], extraEnv: Record<string, string | undefined> = {}) {
  const env: Record<string, string | undefined> = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    ...extraEnv,
  };
  return spawnSync(process.execPath, ["--experimental-strip-types", SCRIPT, ...args], {
    env: env as NodeJS.ProcessEnv,
    encoding: "utf8",
  });
}

test("copy script is renamed off *-test.ts pattern", () => {
  assert.equal(existsSync(OLD_SCRIPT), false, "scripts/copy-live-to-test.ts must not exist");
  assert.equal(existsSync(SCRIPT), true, "scripts/preview-copy-live.ts must exist");
});

test("copy script refuses to run without explicit flag, before reading env or keys", () => {
  const res = runScript([]);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /REFUSING TO RUN without explicit flag --confirm-copy-live-to-test/);
  assert.doesNotMatch(res.stderr, /Missing \.env\.preview\.local/);
});

test("copy script refuses to run when NODE_TEST_CONTEXT is set even with explicit flag", () => {
  const res = runScript(["--confirm-copy-live-to-test"], { NODE_TEST_CONTEXT: "child-v8" });
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /REFUSING TO RUN inside Node's test runner/);
  assert.doesNotMatch(res.stderr, /Missing \.env\.preview\.local/);
});
