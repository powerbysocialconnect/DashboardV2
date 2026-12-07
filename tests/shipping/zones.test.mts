import test from "node:test";
import assert from "node:assert/strict";
import { matchZone, matchesPostcodePattern, parsePostcodePatterns } from "../../lib/shipping/zones.ts";

const z = (id: string, countries: string[], postcode_patterns: string[] = [], position = 0) => ({ id, name: id, countries, postcode_patterns, position, rates: [] });

test("prefix patterns ignore case and spaces", () => {
  assert.equal(matchesPostcodePattern("sw1a 1aa", "SW1"), true);
  assert.equal(matchesPostcodePattern("SE1 7PB", "SW1"), false);
});

test("UK outward-code ranges", () => {
  assert.equal(matchesPostcodePattern("BT15 1AA", "BT1-BT99"), true);
  assert.equal(matchesPostcodePattern("BT1 1AA", "BT2-BT9"), false);
  assert.equal(matchesPostcodePattern("BT9 1AA", "BT2-BT9"), true);
  assert.equal(matchesPostcodePattern("B15 1AA", "BT1-BT99"), false);
});

test("numeric ranges (e.g. Paris)", () => {
  assert.equal(matchesPostcodePattern("75011", "75001-75020"), true);
  assert.equal(matchesPostcodePattern("75116", "75001-75020"), false);
});

test("postcode zone beats country-only zone; position breaks ties", () => {
  const zones = [z("gb", ["GB"], [], 0), z("london", ["GB"], ["SW1", "EC1"], 5)];
  assert.equal(matchZone(zones, { country: "GB", postcode: "sw1a 1aa" })?.id, "london");
  assert.equal(matchZone(zones, { country: "GB", postcode: "M1 1AA" })?.id, "gb");
  assert.equal(matchZone(zones, { country: "gb" })?.id, "gb");
});

test("a postcode-only zone never matches without a postcode", () => {
  assert.equal(matchZone([z("london", ["GB"], ["SW1"])], { country: "GB" }), null);
});

test("no zone for the country", () => {
  assert.equal(matchZone([z("ukie", ["GB", "IE"])], { country: "US" }), null);
});

test("parsePostcodePatterns", () => {
  assert.deepEqual(parsePostcodePatterns("SW1, bt1-bt99 ,  "), { ok: true, patterns: ["SW1", "BT1-BT99"] });
  assert.equal(parsePostcodePatterns("BT9-BT1").ok, false);
  assert.equal(parsePostcodePatterns("BT1-75020").ok, false);
  assert.equal(parsePostcodePatterns("S W 1").ok, true);
});
