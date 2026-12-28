import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { getAllThemes, getThemeByCode } from "../lib/themes/registry.generated";
import { mergeThemeConfigWithDefaults } from "../lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig } from "../lib/themes/validateThemeConfig";
import {
  CONSENT_FIELD_KEYS,
  readStoreConsentText,
  resolveNewsletterConsent,
} from "../lib/newsletter/consent";
import { processNewsletterSubscribe } from "../lib/newsletter/subscribe";
import { DEFAULT_NEWSLETTER_CONSENT } from "../lib/newsletter/messages";

const KEYS = CONSENT_FIELD_KEYS as readonly string[];

/** What the theme's sign-up box shows: the same "saved, theme default, standard line" rule every component uses. */
function shownLine(themeCode: string, savedSections: Record<string, Record<string, unknown>>): string {
  const def = getThemeByCode(themeCode)!;
  const stored = sanitizeStoredConfig(def, { tokens: {}, sections: savedSections });
  const resolved = mergeThemeConfigWithDefaults(def, stored);
  const ordered = [...def.editableSections].sort((a, b) => Number(b.id === "newsletter") - Number(a.id === "newsletter"));
  for (const section of ordered) {
    for (const field of section.fields) {
      if (!KEYS.includes(field.key)) continue;
      const v = (resolved.sections[section.id] as any)?.[field.key];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return DEFAULT_NEWSLETTER_CONSENT;
}

const themesWithBox = getAllThemes().filter((t) =>
  t.editableSections.some((s) => s.id === "newsletter" || s.fields.some((f) => KEYS.includes(f.key)))
);

test("there are themes with a sign-up box to check, including Beauty Klub", () => {
  assert.ok(themesWithBox.length >= 25);
  assert.ok(themesWithBox.some((t) => t.code === "beauty-klub"));
});

test("every theme with a sign-up box: the recorded line equals the shown line, edited and unedited", () => {
  for (const def of themesWithBox) {
    const fields = def.editableSections.flatMap((s) => s.fields.filter((f) => KEYS.includes(f.key)).map((f) => ({ section: s.id, field: f })));

    // Unedited: nothing saved.
    const unedited = resolveNewsletterConsent({
      themeCode: def.code,
      themeSettings: { themeCode: def.code, version: 2, tokens: {}, sections: {} },
    });
    assert.equal(unedited, shownLine(def.code, {}), `${def.code} unedited`);
    const firstDefault = fields.map((f) => String(f.field.defaultValue ?? "").trim()).find(Boolean);
    assert.equal(unedited, firstDefault || DEFAULT_NEWSLETTER_CONSENT, `${def.code} unedited should be theme default or standard`);

    // Edited: the owner wrote their own line in the field the theme offers.
    for (const { section, field } of fields) {
      const custom = `Custom line for ${def.code} ${section}.${field.key}`;
      const saved = { [section]: { enabled: true, [field.key]: custom } };
      const recorded = resolveNewsletterConsent({
        themeCode: def.code,
        themeSettings: { themeCode: def.code, version: 2, tokens: {}, sections: saved },
      });
      assert.equal(recorded, shownLine(def.code, saved), `${def.code} edited ${section}.${field.key}`);
    }
  }
});

test("Beauty Klub: an unedited site records its own default line, an edited one records the edit", () => {
  const unedited = resolveNewsletterConsent({
    themeCode: "beauty-klub",
    themeSettings: { themeCode: "beauty-klub", version: 2, tokens: {}, sections: {} },
  });
  assert.equal(unedited, "By subscribing, you agree to our Privacy Policy.");
  const edited = resolveNewsletterConsent({
    themeCode: "beauty-klub",
    themeSettings: { themeCode: "beauty-klub", version: 2, tokens: {}, sections: { footer: { newsletterConsent: "Our own words." } } },
  });
  assert.equal(edited, "Our own words.");
});

test("themes that give owners no consent field (Fold, Onyx Row, Lacelle) record the standard line", () => {
  for (const code of ["fold", "onyx-row", "lacelle"]) {
    const def = getThemeByCode(code);
    if (!def) continue;
    assert.equal(
      def.editableSections.some((s) => s.fields.some((f) => KEYS.includes(f.key))),
      false,
      `${code} unexpectedly has an editable consent field: update CONSENT_FIELD_KEYS handling`
    );
    const recorded = resolveNewsletterConsent({
      themeCode: code,
      themeSettings: { themeCode: code, version: 2, tokens: {}, sections: { footer: { consentText: "hidden" }, newsletter: { consentText: "hidden" } } },
    });
    assert.equal(recorded, DEFAULT_NEWSLETTER_CONSENT, code);
  }
});

test("every component with a sign-up box reads its line from a field the resolver knows", () => {
  const roots = ["components/themes", "themes"];
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx$/.test(name)) files.push(full);
    }
  };
  for (const r of roots) walk(path.resolve(process.cwd(), r));
  const users = files.filter((f) => /useNewsletterSignup\(/.test(readFileSync(f, "utf8")) && !f.endsWith("useNewsletterSignup.ts"));
  assert.ok(users.length >= 8);
  for (const file of users) {
    const src = readFileSync(file, "utf8");
    assert.ok(
      KEYS.some((k) => new RegExp(`\\b${k}\\b`).test(src)),
      `${file} uses the sign-up hook but reads no known consent field (${KEYS.join(", ")})`
    );
  }
});

test("a published newsletter override wins over the theme's saved value", () => {
  const text = resolveNewsletterConsent({
    themeCode: "core",
    themeSettings: { themeCode: "core", version: 2, tokens: {}, sections: { newsletter: { consentText: "From theme" } } },
    sectionOverrides: [{ section_type: "newsletter", overrides: { consentText: "From override" } }],
  });
  assert.equal(text, "From override");
});

function adminWith(opts: { config?: any; configError?: any; overrides?: any[] }) {
  const calls: Array<{ fn: string; args: any }> = [];
  const admin: any = {
    from(table: string) {
      const q: any = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () =>
          table === "store_theme_configs"
            ? { data: opts.config ?? null, error: opts.configError ?? null }
            : { data: { id: "store-1", subdomain: "demo", current_plan_name: "starter-store", public_status: "published", billing_status: "active", is_disabled: false, access_mode: "public" }, error: null },
        then: (resolve: any) => resolve({ data: opts.overrides ?? [], error: null }),
      };
      return q;
    },
    async rpc(fn: string, args: any) {
      calls.push({ fn, args });
      if (fn === "check_stall_rate_limit") return { data: true, error: null };
      return { data: [{ status: "subscribed", current_subscribers: 1, max_subscribers: 500 }], error: null };
    },
  };
  return { admin, calls };
}

test("a Beauty Klub sign-up records the line the visitor saw (unedited and edited)", async () => {
  for (const [saved, expected] of [
    [{}, "By subscribing, you agree to our Privacy Policy."],
    [{ footer: { newsletterConsent: "Hello, we may email you." } }, "Hello, we may email you."],
  ] as const) {
    const { admin, calls } = adminWith({
      config: { theme_code: "beauty-klub", theme_settings: { themeCode: "beauty-klub", version: 2, tokens: {}, sections: saved }, homepage_layout: [] },
    });
    const res = await processNewsletterSubscribe(admin, { storeId: "store-1", email: "v@example.com", consentText: "browser value" } as any);
    assert.equal(res.ok, true);
    assert.equal(calls.find((c) => c.fn === "subscribe_newsletter_visitor")!.args.p_consent_text, expected);
  }
});

test("a failed settings read is logged without any email, and the standard line is recorded", async () => {
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (...a: unknown[]) => void warnings.push(a.map(String).join(" "));
  try {
    const { admin } = adminWith({ configError: { code: "57014", message: "statement timeout" } });
    const text = await readStoreConsentText(admin, "store-1");
    assert.equal(text, DEFAULT_NEWSLETTER_CONSENT);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /\[newsletter\]/);
    assert.doesNotMatch(warnings[0], /@/);
  } finally {
    console.warn = original;
  }
});
