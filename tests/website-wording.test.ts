import test from "node:test";
import assert from "node:assert/strict";
import { siteText, siteWords } from "@/lib/dashboard/siteWords";
import { flattenNav, getNavTree } from "@/lib/dashboard/navigation";

test("siteWords: a website says website and visitors, a shop says store and shoppers", () => {
  assert.deepEqual(siteWords(true), {
    site: "website",
    Site: "Website",
    people: "visitors",
    People: "Visitors",
    person: "visitor",
    navGroup: "Website",
    shops: "websites",
    menuStarters: "About, Work and Contact",
    buttonExample: "View my work",
    imageButtonExample: "Get in touch",
    faqExamples: ["How long does a project take?", "What do you need from me to start?"],
    iconRowExamples: ["Fast replies", "Clear pricing", "Here to help"],
  });
  assert.equal(siteWords(false).site, "store");
  assert.equal(siteWords(undefined).People, "Shoppers");
  assert.equal(siteWords(null).navGroup, "Online Store");
});

test("siteText: swaps saved shop words only in site mode", () => {
  const text = "Review how your store looks. Make your Store visible to customers.";
  assert.equal(siteText(text, false), text);
  assert.equal(
    siteText(text, true),
    "Review how your website looks. Make your Website visible to visitors."
  );
  assert.equal(siteText("Your storefront", true), "Your website");
  // Code-like words that only contain "store" stay as they are.
  assert.equal(siteText("restore storeId", true), "restore storeId");
});

test("menu: a website shows Website and Website details, a shop keeps Online Store", () => {
  const site = getNavTree(true).map((i) => i.label);
  const shop = getNavTree(false).map((i) => i.label);
  assert.ok(site.includes("Website"));
  assert.ok(!site.some((l) => /store/i.test(l)));
  assert.ok(shop.includes("Online Store"));

  const childLabels = (tree: ReturnType<typeof getNavTree>) =>
    tree.flatMap((i) => (i.children ?? []).map((c) => c.label));
  assert.ok(childLabels(getNavTree(true)).includes("Website details"));
  assert.ok(!childLabels(getNavTree(true)).some((l) => /store/i.test(l)));
  assert.ok(childLabels(getNavTree(false)).includes("Store details"));
  assert.ok(!flattenNav(true).some((l) => /store/i.test(l.label)));
});

test("welcome email: one email, words and steps picked by the site's mode", async () => {
  const { renderWelcome } = await import("@/lib/email/render");
  const base = { storeName: "Ana", dashboardUrl: "https://dashboard.example.com/dashboard", storefrontUrl: "https://ana.example.com" };
  const site = renderWelcome({ ...base, isWebsite: true });
  const shop = renderWelcome({ ...base, isWebsite: false });

  assert.equal(site.subject, "Your PixeoCommerce website is ready");
  assert.match(site.html, /Your website is ready/);
  assert.match(site.text, /View website: https:\/\/ana\.example\.com/);
  for (const out of [site.subject, site.html, site.text]) {
    assert.doesNotMatch(out, /\bstores?\b|storefront|shipping|Stripe|product/i);
  }

  assert.equal(shop.subject, "Your PixeoCommerce store is ready");
  assert.match(shop.text, /Visit store: /);
  assert.match(shop.text, /Set up shipping/);
  assert.match(shop.text, /Connect payments/);
  assert.equal(renderWelcome(base).subject, shop.subject);
});

test("gate page: website and store wording, same page", async () => {
  const { renderStoreGateHtml } = await import("@/lib/storefront/renderStoreGateHtml");
  for (const state of ["disabled", "suspended_unpaid", "paused_full", "trashed"] as const) {
    const site = renderStoreGateHtml({ state, isWebsite: true });
    assert.doesNotMatch(site, /\bstores?\b|storefront|shop/i, state);
    assert.match(site, /Website owner\?/);
    assert.match(renderStoreGateHtml({ state }), /Store owner\?/);
  }
});

test("send.ts and gate route pass the site's mode", async () => {
  const fs = await import("node:fs");
  const send = fs.readFileSync("lib/email/send.ts", "utf8");
  assert.match(send, /isWebsite: Boolean\(mode\?\.isWebsite\)/);
  assert.match(send, /isSiteModeStore\(store\) \? "Your website" : "Your store"/);
  const route = fs.readFileSync("app/store-gate/[subdomain]/route.ts", "utf8");
  assert.match(route, /const gateStore = await lookupGateStore\(subdomain\);/);
  assert.match(route, /isWebsite: gateStore\.isWebsite,/);
});

test("theme editor toasts and hints follow the site's mode", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync("components/theme-editor/ThemeEditor.tsx", "utf8");
  assert.doesNotMatch(src, /on your store|your storefront\.|Your store is updated/);
  assert.match(src, /put it on your \$\{w\.site\}/);
  assert.match(src, /show the bar on your \{w\.site\}/);
});

test("gate page: globe icon for websites, shop icon for stores", async () => {
  const { renderStoreGateHtml } = await import("@/lib/storefront/renderStoreGateHtml");
  const site = renderStoreGateHtml({ isWebsite: true });
  const shop = renderStoreGateHtml({});
  assert.match(site, /<circle cx="12" cy="12" r="10">/);
  assert.doesNotMatch(site, /M15 21v-5/);
  assert.match(shop, /M15 21v-5/);
  assert.match(site, /src="\/pimain2\.png"/);
});

test("Menus and Messages: websites get website wording, shops keep theirs", async () => {
  const { readFileSync } = await import("node:fs");
  const menus = readFileSync("app/dashboard/navigation/page.tsx", "utf8");
  const chat = readFileSync("components/dashboard/ProjectChatWidget.tsx", "utf8");
  assert.match(menus, /Most \{w\.shops\} start with \{w\.menuStarters\}\./);
  assert.doesNotMatch(menus, /Most shops start with Shop/);
  assert.match(chat, /Need a \{site\} tweak, page update, or help\?/);
  assert.equal(`Most ${siteWords(true).shops} start with ${siteWords(true).menuStarters}.`, "Most websites start with About, Work and Contact.");
  assert.equal(`Most ${siteWords(false).shops} start with ${siteWords(false).menuStarters}.`, "Most shops start with Shop, About and Contact.");
  assert.equal(`Need a ${siteWords(true).site} tweak, page update, or help?`, "Need a website tweak, page update, or help?");
  assert.equal(`Need a ${siteWords(false).site} tweak, page update, or help?`, "Need a store tweak, page update, or help?");
});

test("starter page ideas: websites get no delivery or returns page", async () => {
  const { starterPageIdeas } = await import("@/lib/pages/starterPageIdeas");
  const shop = starterPageIdeas(false).map((i) => i.title);
  const site = starterPageIdeas(true).map((i) => i.title);
  assert.ok(shop.includes("Delivery and returns"));
  assert.ok(!site.some((t) => /delivery|returns|shop|store/i.test(t)));
  assert.ok(site.includes("About me") && site.includes("Contact"));
});

test("page editor placeholders: websites get website examples, stores keep shop ones", () => {
  const site = siteWords(true);
  const shop = siteWords(false);
  assert.equal(shop.buttonExample, "Shop now");
  assert.equal(shop.imageButtonExample, "Shop now");
  assert.equal(shop.faqExamples[0], "How long does delivery take?");
  assert.deepEqual(shop.iconRowExamples, ["Free delivery", "Easy returns", "Here to help"]);
  const all = [site.buttonExample, site.imageButtonExample, ...site.faqExamples, ...site.iconRowExamples].join(" ");
  assert.doesNotMatch(all, /shop|store|deliver|return/i);
});

test("billing failed-payment line: shops keep 'shop', websites say 'website'", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("app/dashboard/billing/page.tsx", "utf8");
  assert.ok(src.includes('keep your ${w.site === "website" ? "website" : "shop"} open.'));
  assert.ok(!src.includes("keep your ${w.site} open"));
});
