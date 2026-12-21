import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_STARTER_PAGES,
  STARTER_PAGE_LABELS,
  ensureThemeStarterPages,
  planStarterPages,
  starterPageDraft,
  starterPageSections,
} from "@/lib/themes/starterPages";
import { applyThemeStarterPages } from "@/lib/themes/applyThemeStarterPages";
import { findStorePageFor } from "@/lib/themes/samplePageLinks";
import { ownerPageContent, ownerPageContentPatch, withOwnerPageContent } from "@/lib/stores/ownerPages";
import { liveLinkTarget } from "@/themes/beauty-klub/homeAnchors";
import { beautyKlubTheme } from "@/themes/beauty-klub/definition";

type Row = Record<string, any>;

/** Minimal Supabase stand-in: stores + store_pages, unique (store_id, slug) like the real table. */
function mockDb(stores: Row[], pages: Row[]) {
  const tables: Record<string, Row[]> = { stores: [...stores], store_pages: [...pages] };
  const from = (table: string) => {
    const filters: Array<(r: Row) => boolean> = [];
    let upsertRows: Row[] | null = null;
    let ignoreDuplicates = false;
    const run = () => {
      if (upsertRows) {
        const inserted: Row[] = [];
        for (const row of upsertRows) {
          const clash = tables[table].find((r) => r.store_id === row.store_id && r.slug === row.slug);
          if (clash) {
            if (!ignoreDuplicates) return { data: null, error: { message: "duplicate key" } };
            continue;
          }
          tables[table].push({ ...row });
          inserted.push(row);
        }
        return { data: inserted, error: null };
      }
      return { data: tables[table].filter((r) => filters.every((f) => f(r))), error: null };
    };
    const q: any = {
      select: () => q,
      eq: (col: string, val: unknown) => {
        filters.push((r) => r[col] === val);
        return q;
      },
      upsert: (rows: Row[], opts: { ignoreDuplicates?: boolean }) => {
        upsertRows = rows;
        ignoreDuplicates = Boolean(opts?.ignoreDuplicates);
        return q;
      },
      maybeSingle: async () => {
        const res = run();
        return { data: (res.data ?? [])[0] ?? null, error: res.error };
      },
      then: (resolve: (v: unknown) => void, reject: (e: unknown) => void) => Promise.resolve(run()).then(resolve, reject),
    };
    return q;
  };
  return { client: { from } as any, tables };
}

const STORE = { id: "s1", name: "Rose Lab", contact_email: "hello@roselab.test", description: "", current_plan_name: "premium-store" };
const BK_LABELS = beautyKlubTheme.starterPages ?? [];
const pagesOf = (tables: Record<string, Row[]>) => tables.store_pages.filter((p) => p.store_id === "s1");

test("Beauty Klub lists its footer menu 2 and 3 pages, and each has starter text", () => {
  assert.deepEqual([...BK_LABELS], ["Delivery", "Return Policy", "Gift Card", "Loyalty Program", "About Us", "Reviews", "Contacts", "Stores"]);
  for (const label of BK_LABELS) assert.ok(STARTER_PAGE_LABELS.includes(label), `${label} has starter text`);
  const footer = beautyKlubTheme.editableSections.find((s) => s.id === "footer")!;
  const menuLabels = ["menu2Links", "menu3Links"].flatMap((key) =>
    (footer.fields.find((f) => f.key === key)!.defaultValue as Array<{ label: string }>).map((l) => l.label)
  );
  assert.deepEqual(menuLabels, [...BK_LABELS]);
});

test("starter pages are created once and never overwrite or duplicate the owner's pages", async () => {
  // The owner already has a shipping page (matches "Delivery") and an unpublished "Reviews" draft.
  const own = [
    { store_id: "s1", title: "Shipping", slug: "shipping", content_json: [{ type: "text", content: "Owner text" }], is_published: true },
    { store_id: "s1", title: "Reviews", slug: "reviews", content_json: [], is_published: false },
  ];
  const { client, tables } = mockDb([STORE], own);

  const first = await ensureThemeStarterPages(client, "s1", BK_LABELS);
  assert.equal(first.error, undefined);
  assert.deepEqual(first.created, ["return-policy", "gift-card", "loyalty-program", "about-us", "contacts", "stores"]);

  // Owner pages untouched; no second Delivery / Reviews page.
  const after = pagesOf(tables);
  assert.equal(after.find((p) => p.slug === "shipping")!.content_json[0].content, "Owner text");
  assert.equal(after.find((p) => p.slug === "reviews")!.is_published, false);
  assert.equal(after.filter((p) => p.slug === "delivery").length, 0);
  assert.equal(after.length, 8);

  // New pages: published, in the footer, editable text section.
  const gift = after.find((p) => p.slug === "gift-card")!;
  // Offer pages are drafts: shoppers never read the owner note, and the footer link stays hidden.
  assert.equal(gift.is_published, false);
  assert.equal(after.find((p) => p.slug === "loyalty-program")!.is_published, false);
  assert.equal(after.find((p) => p.slug === "about-us")!.is_published, true);
  assert.equal(gift.show_in_footer, true);
  assert.equal(gift.show_in_header, false);
  assert.equal(ownerPageContent(gift.content_json), "Add your gift card details here, then publish this page.");
  // Contacts is one contact form section: heading, intro, public email once, working form.
  const contacts = after.find((p) => p.slug === "contacts")!;
  assert.deepEqual(contacts.content_json.map((s: any) => s.type), ["contact_form"]);
  assert.equal(contacts.content_json[0].form_heading, "Contacts");
  assert.equal(contacts.content_json[0].email, "hello@roselab.test");
  assert.ok(!contacts.content_json[0].intro.includes("@"));
  assert.equal(ownerPageContent(contacts.content_json), "Use the form to send us a message.");

  // Running it again makes no copies.
  const second = await ensureThemeStarterPages(client, "s1", BK_LABELS);
  assert.deepEqual(second.created, []);
  assert.equal(pagesOf(tables).length, 8);
});

test("a slug taken in the meantime is kept, not overwritten", async () => {
  const { client, tables } = mockDb([STORE], []);
  const drafts = planStarterPages(BK_LABELS, [], STORE);
  assert.equal(drafts.length, 8);
  // Another request creates "contacts" between planning and insert: the upsert skips it.
  tables.store_pages.push({ store_id: "s1", title: "Talk to us", slug: "contacts", content_json: [{ type: "text", content: "Mine" }] });
  const res = await ensureThemeStarterPages(client, "s1", BK_LABELS);
  assert.ok(!res.created.includes("contacts"));
  assert.equal(pagesOf(tables).filter((p) => p.slug === "contacts").length, 1);
  assert.equal(pagesOf(tables).find((p) => p.slug === "contacts")!.content_json[0].content, "Mine");
});

test("the plan's page limit is respected", async () => {
  const { client, tables } = mockDb([{ ...STORE, current_plan_name: "launch" }], []);
  const res = await ensureThemeStarterPages(client, "s1", BK_LABELS);
  // Launch allows 5 pages including the home page: 4 starter pages fit, in menu order.
  assert.deepEqual(res.created, ["delivery", "return-policy", "gift-card", "loyalty-program"]);
  assert.equal(pagesOf(tables).length, 4);
});

test("starter text makes no claims and falls back to the store name", () => {
  const noEmail = { name: "", contact_email: null, description: null };
  for (const label of STARTER_PAGE_LABELS) {
    const withEmail = starterPageDraft(label, STORE)!;
    const bare = starterPageDraft(label, noEmail)!;
    for (const text of [withEmail.content, bare.content]) {
      assert.doesNotMatch(text, /free|points|stars|rated|award|\d+%|days|guarantee|branches|locations|ask us about|offer|available/i, `${label}: ${text}`);
      assert.doesNotMatch(text, /undefined|null|\{|\}/);
    }
    assert.ok(!bare.content.includes("@"));
  }
  assert.match(starterPageDraft("Delivery", noEmail)!.content, /our store/);
  // Offer pages are owner drafts, with or without an email; other pages are published.
  for (const label of STARTER_PAGE_LABELS) {
    const draft = starterPageDraft(label, STORE)!;
    const isOffer = label === "Gift Card" || label === "Loyalty Program";
    assert.equal(Boolean(draft.draft), isOffer || label === "Work" || label === "Services" || label === "FAQ" || DEFAULT_STARTER_PAGES.includes(label), label);
    if (isOffer) assert.match(draft.content, /^Add your .* details here, then publish this page\.$/);
  }
  // Contacts: the public email shows once (the form's Email block), never in the text; without
  // one the block is empty (hidden) and the owner's account email is never published.
  assert.equal(starterPageDraft("Contacts", STORE)!.content, "Use the form to send us a message.");
  assert.deepEqual(starterPageDraft("Contacts", STORE)!.contactForm, { email: "hello@roselab.test" });
  const bareContacts = starterPageDraft("Contacts", noEmail)!;
  assert.equal(bareContacts.content, "Use the form to send us a message.");
  assert.deepEqual(bareContacts.contactForm, { email: "" });
  assert.equal(starterPageSections(bareContacts)[0].email, "");
  assert.equal(starterPageDraft("Delivery", STORE)!.contactForm, undefined);
  assert.equal(starterPageDraft("About Us", { ...STORE, description: "Small-batch skincare." })!.content.split("\n")[0], "Small-batch skincare.");
  assert.equal(starterPageDraft("Unknown", STORE), null);
});

test("themes without starter pages are left alone", async () => {
  const { client, tables } = mockDb([STORE], []);
  assert.deepEqual(await ensureThemeStarterPages(client, "s1", undefined), { created: [] });
  assert.deepEqual(await ensureThemeStarterPages(client, "s1", []), { created: [] });
  assert.equal(tables.store_pages.length, 0);
});

test("live links open the starter pages, including the category menu's Gift Cards tab", () => {
  const pages = planStarterPages(BK_LABELS, [], STORE).map(({ title, slug }) => ({ title, slug }));
  const ctx = { anchors: new Set(["footer"]), pages, hasSale: false };
  for (const label of BK_LABELS) assert.ok(liveLinkTarget({ label, url: "/#footer" }, ctx), label);
  assert.equal(liveLinkTarget({ label: "Gift Cards", url: "/#footer" }, ctx), "/gift-card");
  assert.equal(liveLinkTarget({ label: "Stores", url: "/#footer" }, ctx), "/stores");
  // Legal links have no starter page and stay hidden.
  assert.equal(liveLinkTarget({ label: "Public Offer", url: "/#footer" }, ctx), null);
  // Aliases work both ways.
  assert.equal(findStorePageFor("Gift Cards", [{ title: "Gift Card", slug: "gift-card" }])?.slug, "gift-card");
  assert.equal(findStorePageFor("Shipping", [{ title: "Delivery", slug: "delivery" }])?.slug, "delivery");
});

test("owner dashboard text reads and writes the page's text section", () => {
  const sections = withOwnerPageContent([], "About", "Line one\nLine two");
  assert.equal(sections.length, 1);
  assert.equal(sections[0].type, "text");
  assert.equal(sections[0].heading, "About");
  assert.equal(ownerPageContent(sections), "Line one\n\nLine two");
  const edited = withOwnerPageContent([{ id: "img", type: "image" }, ...sections], "About", "New");
  assert.equal(edited.length, 2);
  assert.equal(edited[0].type, "image");
  assert.equal(edited[1].heading, "About");
  assert.equal(ownerPageContent(edited), "New");
  assert.equal(ownerPageContent(null), "");
});

test("a contact page made of one form section is edited through the form's intro", () => {
  const json = [{ id: "c", type: "contact_form", form_heading: "Contacts", intro: "Old", email: "a@b.test" }];
  assert.equal(ownerPageContent(json), "Old");
  assert.equal(ownerPageContentPatch(json, { title: "Contacts", content: "Old" }), null);
  const edited = ownerPageContentPatch(json, { title: "Contacts", nextTitle: "Contact us", content: "New" })!;
  assert.equal(edited.length, 1);
  assert.deepEqual(edited[0], { ...json[0], intro: "New", form_heading: "Contact us" });
  // A form without an intro is not the page text: a text section is added above it.
  const plain = withOwnerPageContent([{ id: "f", type: "contact_form" }], "Contact", "Hi");
  assert.deepEqual(plain.map((s: any) => s.type), ["text", "contact_form"]);
});

test("a title or toggle save keeps page-builder formatting; only changed text rewrites the section", () => {
  // Rich section from the admin page builder: a heading node, bold and a link.
  const rich = {
    id: "sec-1",
    type: "text",
    heading: "Delivery",
    content: "",
    content_doc: {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "UK orders" }] },
        { type: "paragraph", content: [{ type: "text", text: "Ships in ", marks: [] }, { type: "text", text: "two days", marks: [{ type: "bold" }] }] },
        { type: "paragraph", content: [{ type: "text", text: "Contact", marks: [{ type: "link", attrs: { href: "/contacts" } }] }] },
      ],
    },
  };
  const json = [rich, { id: "img", type: "image" }];
  const shown = ownerPageContent(json); // what the dashboard textarea shows and sends back

  // Toggle save (same text, same title): nothing changes.
  assert.equal(ownerPageContentPatch(json, { title: "Delivery", content: shown }), null);
  assert.equal(ownerPageContentPatch(json, { title: "Delivery", content: shown.replace(/\n/g, "\r\n") + "\n" }), null);

  // Rename with the same text: formatting kept, heading follows the title.
  const renamed = ownerPageContentPatch(json, { title: "Delivery", nextTitle: "Shipping", content: shown })!;
  assert.equal(renamed[0].heading, "Shipping");
  assert.deepEqual(renamed[0].content_doc, rich.content_doc);
  assert.equal(renamed[1].type, "image");
  // A heading the owner set themselves is not replaced by a rename.
  assert.equal(ownerPageContentPatch([{ ...rich, heading: "Our shipping" }], { title: "Delivery", nextTitle: "Shipping" }), null);

  // Edited text rewrites the section's text.
  const edited = ownerPageContentPatch(json, { title: "Delivery", content: "New text" })!;
  assert.equal(ownerPageContent(edited), "New text");
  assert.equal(edited[0].heading, "Delivery");
  assert.equal(edited[1].type, "image");
});

test("every theme without its own starter pages gets four unpublished drafts, once", async () => {
  // Themes that list their own pages are unaffected; every other theme uses the generic set.
  const { client, tables } = mockDb([STORE], [
    { store_id: "s1", title: "Contact us", slug: "contact-us", is_published: true, content_json: [] },
  ]);
  const first = await applyThemeStarterPages(client, "s1", "core");
  // The owner's "Contact us" page counts as Contact: no duplicate.
  assert.deepEqual(first.created, ["about", "shipping-and-returns", "privacy-policy"]);
  const rows = pagesOf(tables);
  for (const slug of first.created) assert.equal(rows.find((p) => p.slug === slug)!.is_published, false, slug);
  assert.equal(rows.find((p) => p.slug === "contact-us")!.is_published, true);
  assert.deepEqual((await applyThemeStarterPages(client, "s1", "core")).created, []);
  assert.equal(pagesOf(tables).length, 4);
  // Drafts carry honest placeholders, not legal or policy text.
  for (const label of DEFAULT_STARTER_PAGES) {
    const draft = starterPageDraft(label, STORE)!;
    assert.equal(draft.draft, true, label);
    assert.doesNotMatch(draft.content, /we (ship|deliver|collect|never|always)|within|guarantee|free/i, label);
  }
});

test("the generic drafts skip plans with a page limit, so small plans keep their room", async () => {
  const { client, tables } = mockDb([{ ...STORE, current_plan_name: "launch" }], []);
  assert.deepEqual((await applyThemeStarterPages(client, "s1", "core")).created, []);
  assert.equal(pagesOf(tables).length, 0);
});

test("a Shipping and returns page stands in for Delivery and Return Policy", () => {
  const pages = [{ title: "Shipping & Returns", slug: "shipping-and-returns" }];
  assert.equal(findStorePageFor("Delivery", pages)?.slug, "shipping-and-returns");
  assert.equal(findStorePageFor("Return Policy", pages)?.slug, "shipping-and-returns");
  assert.equal(findStorePageFor("Privacy Policy", pages), null);
});
