import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";

const {
  STALL_CHECKOUT_BRANDING_API_VERSION,
  buildStallCheckoutBranding,
  sanitizeStatementDescriptorSuffix,
} = await import("../lib/stalls/checkoutBranding");

test("sanitizeStatementDescriptorSuffix cleans forbidden chars, accents, and enforces length", () => {
  assert.equal(sanitizeStatementDescriptorSuffix("Lafamousboutique"), "Lafamousboutique");
  assert.equal(
    sanitizeStatementDescriptorSuffix(`Café <"La" \\ '*Famous*' >  Boutique`),
    "Cafe La Famous Boutiqu"
  );
  assert.equal(sanitizeStatementDescriptorSuffix("123456"), undefined);
  assert.equal(sanitizeStatementDescriptorSuffix("   ***   "), undefined);
  assert.equal(sanitizeStatementDescriptorSuffix(null), undefined);
  assert.equal(
    sanitizeStatementDescriptorSuffix("A very long stall display name that exceeds limit")!.length <= 22,
    true
  );
});

test("buildStallCheckoutBranding uses stall name, falls back to subdomain, and validates https logo URL", () => {
  assert.deepEqual(
    buildStallCheckoutBranding({
      name: "Lafamousboutique",
      subdomain: "lafamousboutique",
      logo_url: "https://cdn.example.com/logo.png",
    }),
    {
      brandingSettings: {
        display_name: "Lafamousboutique",
        logo: { type: "url", url: "https://cdn.example.com/logo.png" },
      },
      statementDescriptorSuffix: "Lafamousboutique",
    }
  );

  // Non-HTTPS or invalid logo URL is omitted
  assert.deepEqual(
    buildStallCheckoutBranding({
      name: "  ",
      subdomain: "lafamous",
      logo_url: "http://insecure.example.com/logo.png",
    }),
    {
      brandingSettings: {
        display_name: "lafamous",
      },
      statementDescriptorSuffix: "lafamous",
    }
  );

  assert.equal(STALL_CHECKOUT_BRANDING_API_VERSION, "2025-09-30.clover");
});

test("stall checkout route wires branding_settings and statement_descriptor_suffix without touching global lib/stripe.ts", () => {
  const checkoutSrc = readFileSync(
    resolve("app/api/stalls/[subdomain]/checkout/route.ts"),
    "utf8"
  );
  const stripeSrc = readFileSync(resolve("lib/stripe.ts"), "utf8");

  assert.match(checkoutSrc, /buildStallCheckoutBranding/);
  assert.match(checkoutSrc, /statement_descriptor_suffix:\s*stallBranding\.statementDescriptorSuffix/);
  assert.match(checkoutSrc, /branding_settings:\s*stallBranding\.brandingSettings/);
  assert.match(checkoutSrc, /createStallCheckoutSession/);
  assert.match(stripeSrc, /apiVersion:\s*"2025-02-24\.acacia"/);
});
