/**
 * The website contact form's hidden bot trap. Browsers autofill a field named "website" with the
 * visitor's own web address, which used to make real messages look like spam and get dropped with no
 * error. The trap is now the field "pc_hp". These tests run the real route and processor against a
 * fake database; the email sender is stubbed so no mail is sent.
 */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";

type Row = Record<string, unknown>;
let stores: Row[] = [];
let contactMessages: Row[] = [];
const sentEmails: unknown[] = [];

function fakeAdminClient() {
  return {
    from(table: string) {
      const filters: [string, unknown][] = [];
      let insertValues: Row | null = null;
      const rows = () => (table === "stores" ? stores : table === "contact_messages" ? contactMessages : []);
      const q: any = {
        select: () => q,
        eq(column: string, value: unknown) {
          filters.push([column, value]);
          return q;
        },
        maybeSingle: async () => ({
          data: rows().find((r) => filters.every(([c, v]) => r[c] === v)) ?? null,
          error: null,
        }),
        insert(values: Row) {
          insertValues = values;
          return q;
        },
        single: async () => {
          const row = { id: `cm-${contactMessages.length + 1}`, ...insertValues } as Row;
          contactMessages.push(row);
          return { data: { id: row.id }, error: null };
        },
      };
      return q;
    },
  };
}

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => fakeAdminClient(),
    createServerSupabaseClient: async () => ({
      auth: { getUser: async () => ({ data: { user: null }, error: null }) },
    }),
  },
});

mock.module("@/lib/email/resend", {
  namedExports: {
    sendResendEmail: async (opts: unknown) => {
      sentEmails.push(opts);
      return { ok: true, id: "email-1" };
    },
  },
});

const { POST } = await import("../app/api/storefront/contact/route");

function reset() {
  stores = [
    {
      id: "store_pub",
      name: "Founder Portfolio",
      subdomain: "founder-portfolio",
      owner_id: "owner-1",
      contact_email: "owner@example.test",
      current_plan_name: "basic-site",
      public_status: "live",
      billing_status: "active",
      is_disabled: false,
      access_mode: "public",
    },
  ];
  contactMessages = [];
  sentEmails.length = 0;
}

function submit(body: Record<string, unknown>) {
  return POST(
    new NextRequest("http://localhost/api/storefront/contact", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storeId: "store_pub", ...body }),
    })
  );
}

const visitor = { name: "Ada Lovelace", email: "ada@example.com", message: "Can we talk about a project?" };

test("a real visitor whose browser autofilled the old website field still gets the message saved", async () => {
  reset();
  const res = await submit({ ...visitor, website: "https://ada.example" });
  const json = await res.json();
  assert.equal(res.status, 200);
  assert.equal(json.ignored, undefined, "the message is not treated as spam");
  assert.equal(contactMessages.length, 1);
  assert.equal(contactMessages[0].email, "ada@example.com");
});

test("a bot that fills the hidden pc_hp trap is dropped silently", async () => {
  reset();
  const res = await submit({ ...visitor, pc_hp: "http://spam.example" });
  const json = await res.json();
  assert.equal(res.status, 200);
  assert.equal(json.ignored, true);
  assert.equal(contactMessages.length, 0, "nothing is stored");
  assert.equal(sentEmails.length, 0, "no email is sent");
});

test("a normal submission with the hidden pc_hp trap left empty is saved", async () => {
  reset();
  const res = await submit({ ...visitor, pc_hp: "" });
  assert.equal(res.status, 200);
  assert.equal(contactMessages.length, 1);
});

test("the forms name the trap pc_hp and no longer use the name website", () => {
  const groundwork = readFileSync(new URL("../themes/groundwork/ContactPage.tsx", import.meta.url), "utf8");
  const section = readFileSync(
    new URL("../components/themes/sections/page_blocks/index.tsx", import.meta.url),
    "utf8"
  );
  for (const source of [groundwork, section]) {
    assert.match(source, /name="pc_hp"/);
    assert.doesNotMatch(source, /name="website"/);
  }
});
