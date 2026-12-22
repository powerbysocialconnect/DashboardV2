import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest, NextResponse } from "next/server";
import { BUYER_COOKIE_SECONDS, buyerCookieValue, cookieNeedsRenewal, verifyBuyerCookie } from "../lib/stalls/buyerTokens";
import { doubledSessionCookies, dropHostOnlyCopies, writeSessionCookies } from "../lib/supabase/middleware";

process.env.STALL_CHAT_SECRET = "test-secret-0123456789";
const DAY = 86_400_000;

test("a stall cookie is renewed at most once a day and lasts as long as a browser allows", () => {
  const made = Date.now();
  const cookie = buyerCookieValue("u1", "store-a", "s1", made);
  assert.equal(cookieNeedsRenewal(cookie, made + DAY / 2), false);
  assert.equal(cookieNeedsRenewal(cookie, made + 2 * DAY), true);
  assert.ok(verifyBuyerCookie(cookie, made + 390 * DAY));
  assert.equal(verifyBuyerCookie(cookie, made + BUYER_COOKIE_SECONDS * 1000 + 1000), null);
  // Cookies from before this change end after 30 days, so they renew on first use.
  assert.equal(cookieNeedsRenewal(`u1.store-a.s1.${Math.floor(made / 1000) + 30 * 86_400}.x`, made), true);
});

test("a sign-in renewed on a stall address is saved for all of pixeocommerce.com, and only there", () => {
  const written = (host: string) => {
    const response = NextResponse.next();
    writeSessionCookies(new NextRequest(`https://${host}/`, { headers: { host } }), response, [
      { name: "sb-x-auth-token", value: "new", options: { maxAge: 400 * 86_400, path: "/" } },
    ]);
    return response.cookies.get("sb-x-auth-token");
  };
  const stall = written("anna.pixeocommerce.com");
  assert.equal(stall?.domain, ".pixeocommerce.com");
  assert.equal(stall?.maxAge, 400 * 86_400);
  assert.equal(stall?.secure, true);
  assert.equal(written("notpixeocommerce.com")?.domain, undefined);
});

test("an old sign-in cookie for one host only is found and removed, and the shared one stays", () => {
  const request = (host: string, cookie: string) => new NextRequest(`https://${host}/`, { headers: { host, cookie } });
  const twice = "sb-x-auth-token.0=old; other=1; sb-x-auth-token.0=new; other=2; sb-x-auth-token.1=b";
  const platform = request("dashboard.pixeocommerce.com", twice);
  assert.deepEqual(doubledSessionCookies(platform), ["sb-x-auth-token.0"]);
  assert.deepEqual(doubledSessionCookies(request("shop.example.com", twice)), []);
  assert.deepEqual(doubledSessionCookies(request("pixeocommerce.com", "sb-x-auth-token=a")), []);

  const response = NextResponse.next();
  writeSessionCookies(platform, response, [{ name: "sb-x-auth-token.0", value: "new" }]);
  dropHostOnlyCopies(platform, response, ["sb-x-auth-token.0"]);
  const [kept, dropped] = response.headers.getSetCookie();
  assert.match(kept, /=new;.*Domain=\.?pixeocommerce\.com/);
  assert.match(dropped, /=;.*Max-Age=0/);
  assert.doesNotMatch(dropped, /Domain/);
});
