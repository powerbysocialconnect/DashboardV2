import assert from "node:assert/strict";
import { register } from "node:module";
import { mock, test } from "node:test";
import { NextRequest, NextResponse } from "next/server";

let profileName = "";
let saved: unknown[] = [];
const admin = {
  from: (table: string) => ({
    update: (values: unknown) => ({
      eq: async (column: string, id: string) => {
        saved.push([table, values, column, id]);
        return { error: null };
      },
    }),
  }),
};

mock.module("@/lib/supabase/server", { namedExports: { createAdminClient: () => admin } });
mock.module("@/lib/stalls/buyer", {
  namedExports: { getStallBuyer: async () => ({ userId: "u1", email: "sam@example.com", name: profileName }) },
});
mock.module("@/lib/stalls/chatHttp", {
  namedExports: {
    ipLimited: async () => false,
    emailLimited: async () => false,
    stallLimited: async () => false,
    readBody: (request: NextRequest) => request.json(),
    reply: (body: unknown, status = 200) => NextResponse.json(body, { status }),
    refuse: (error: string, status = 400) => NextResponse.json({ error }, { status }),
    chatFailure: () => NextResponse.json({}, { status: 500 }),
  },
});
// messaging.ts uses TypeScript that strip-only mode cannot read, so it is swapped before it is ever loaded.
const messaging = `
  export const loadChatStall = async () => ({ id: "store-a", blocked: false });
  export const loadChatItem = async () => null;
  export const createThread = async () => ({ id: "t1" });
  export const addMessage = async () => "m1";
  export const assertCanOffer = async () => {};
  export const createBuyerOffer = async () => "o1";
  export const offerFacts = () => undefined;
`;
const hooks = `export const resolve = (specifier, context, next) =>
  specifier === "@/lib/stalls/messaging"
    ? { url: ${JSON.stringify(`data:text/javascript,${encodeURIComponent(messaging)}`)}, shortCircuit: true }
    : next(specifier, context);`;
register(`data:text/javascript,${encodeURIComponent(hooks)}`);
mock.module("@/lib/stalls/notifyStall", { namedExports: { notifyStall: async () => {} } });

test("a buyer's typed name is saved to their profile only when it has none", async () => {
  const { POST } = await import("@/app/api/stalls/messages/route");
  const send = (body: object) =>
    POST(
      new NextRequest("http://localhost/api/stalls/messages", {
        method: "POST",
        headers: { origin: "http://localhost", host: "localhost" },
        body: JSON.stringify({ message: "Hello", ...body }),
      })
    );

  assert.equal((await send({ name: "  Sam   Lee " })).status, 200);
  assert.deepEqual(saved, [["profiles", { full_name: "Sam Lee" }, "id", "u1"]]);

  saved = [];
  assert.equal((await send({ name: "www.example.com" })).status, 400);
  assert.deepEqual(saved, []);

  profileName = "Sam";
  assert.equal((await send({ name: "Other" })).status, 200);
  assert.equal((await send({})).status, 200);
  assert.deepEqual(saved, []);
});
