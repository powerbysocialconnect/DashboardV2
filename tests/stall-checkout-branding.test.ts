import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";

const {
  STALL_CHECKOUT_BRANDING_API_VERSION,
  buildStallCheckoutBranding,
  createStallCheckoutSession,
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

test("createStallCheckoutSession retries without branding_settings (keeping suffix) when branded create fails", async () => {
  const calls: Array<{ client: string; params: Record<string, unknown> }> = [];
  const warnings: string[] = [];

  const brandedClient = {
    checkout: {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          calls.push({ client: "branded", params });
          throw new Error("branding_settings rejected");
        },
      },
    },
  };
  const fallbackClient = {
    checkout: {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          calls.push({ client: "fallback", params });
          return { id: "cs_fallback", url: "https://checkout.stripe.com/fallback" };
        },
      },
    },
  };

  const session = await createStallCheckoutSession(
    {
      mode: "payment",
      branding_settings: { display_name: "Lafamousboutique" },
      payment_intent_data: {
        transfer_group: "ord-1",
        statement_descriptor_suffix: "Lafamousboutique",
      },
      success_url: "https://example.com/ok",
      cancel_url: "https://example.com/cancel",
    },
    {
      brandedClient: brandedClient as never,
      fallbackClient: fallbackClient as never,
      logWarn: (msg) => warnings.push(msg),
    }
  );

  assert.equal(session.id, "cs_fallback");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].client, "branded");
  assert.equal(calls[1].client, "fallback");
  assert.equal("branding_settings" in calls[1].params, false);
  assert.equal(
    (calls[1].params.payment_intent_data as Record<string, unknown>).statement_descriptor_suffix,
    "Lafamousboutique"
  );
  assert.equal(warnings.length, 1);
});

test("createStallCheckoutSession uses fallback directly when branding_settings is absent", async () => {
  let brandedCalled = false;
  let fallbackCalled = false;

  const session = await createStallCheckoutSession(
    {
      mode: "payment",
      success_url: "https://example.com/ok",
      cancel_url: "https://example.com/cancel",
    },
    {
      brandedClient: {
        checkout: {
          sessions: {
            create: async () => {
              brandedCalled = true;
              return { id: "cs_branded" };
            },
          },
        },
      } as never,
      fallbackClient: {
        checkout: {
          sessions: {
            create: async () => {
              fallbackCalled = true;
              return { id: "cs_plain" };
            },
          },
        },
      } as never,
    }
  );

  assert.equal(session.id, "cs_plain");
  assert.equal(brandedCalled, false);
  assert.equal(fallbackCalled, true);
});
