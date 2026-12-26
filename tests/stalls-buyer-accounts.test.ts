import assert from "node:assert/strict";
import { after, test } from "node:test";
import {
  buyerCookieValue,
  handoffTarget,
  isStallOwnHost,
  readBuyerCookie,
  sameOrigin,
} from "../lib/stalls/buyerTokens";

const prevRootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
const prevChatSecret = process.env.STALL_CHAT_SECRET;
process.env.NEXT_PUBLIC_ROOT_DOMAIN = "pixeocommerce.com";
process.env.STALL_CHAT_SECRET = "test-secret-0123456789";
after(() => {
  if (prevRootDomain === undefined) delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  else process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRootDomain;
  if (prevChatSecret === undefined) delete process.env.STALL_CHAT_SECRET;
  else process.env.STALL_CHAT_SECRET = prevChatSecret;
});

test("a stall buyer cookie works for its own stall only, until it expires", () => {
  const value = buyerCookieValue("user-1", "store-a", "session-1", 0);
  assert.deepEqual(readBuyerCookie(value, "store-a", 1000), { userId: "user-1", storeId: "store-a", sessionId: "session-1" });
  assert.equal(readBuyerCookie(value, "store-b", 1000), null);
  assert.equal(readBuyerCookie(value, "store-a", 401 * 86_400_000), null);
  assert.equal(readBuyerCookie(value.replace("user-1", "user-2"), "store-a", 1000), null);
  assert.equal(readBuyerCookie(value.replace("session-1", "session-2"), "store-a", 1000), null);
  assert.equal(readBuyerCookie(`${value}.x`, "store-a", 1000), null);
  assert.equal(readBuyerCookie(undefined, "store-a"), null);
});

test("a hand-off returns only to a verified domain of the stall", () => {
  const domains = ["shop.example.com"];
  assert.equal(handoffTarget("https://shop.example.com/items/1?x=1", domains)?.path, "/items/1?x=1");
  for (const bad of [
    "https://evil.example.com/",
    "https://shop.example.com.evil.com/",
    "https://shop.example.com@evil.com/",
    "https://user@shop.example.com/",
    "https:\\\\evil.com",
    "javascript:alert(1)",
    "/relative",
    null,
  ]) {
    assert.equal(handoffTarget(bad, domains), null, String(bad));
  }
});

test("only a stall's own domain counts as one", () => {
  assert.equal(isStallOwnHost("shop.example.com"), true);
  for (const host of ["www.pixeocommerce.com", "a.pixeocommerce.com", "localhost:3000", "a.localhost:3000", "x.vercel.app"]) {
    assert.equal(isStallOwnHost(host), false, host);
  }
});

test("cookie-signed writes must come from the same host", () => {
  const request = (origin?: string) =>
    new Request("http://localhost:3000/api", { headers: { host: "localhost:3000", ...(origin ? { origin } : {}) } });
  assert.equal(sameOrigin(request()), true);
  assert.equal(sameOrigin(request("http://localhost:3000")), true);
  assert.equal(sameOrigin(request("https://evil.com")), false);
  assert.equal(sameOrigin(request("null")), false);
});
