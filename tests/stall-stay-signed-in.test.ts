import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest, NextResponse } from "next/server";
import { BUYER_COOKIE_SECONDS, buyerCookieValue, cookieNeedsRenewal, verifyBuyerCookie } from "../lib/stalls/buyerTokens";
import { dropHostOnlyCopies, markSignedOut, settleSession, writeSessionCookies } from "../lib/supabase/middleware";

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

const session = (expires_at: number, who: string) =>
  `base64-${Buffer.from(JSON.stringify({ expires_at, who })).toString("base64url")}`;
const parts = (value: string, count: number) => {
  const size = Math.ceil(value.length / count);
  return Array.from({ length: count }, (_, i) => `sb-x-auth-token.${i}=${value.slice(i * size, (i + 1) * size)}`);
};
const request = (host: string, cookies: string[]) =>
  new NextRequest(`https://${host}/buying`, { headers: { host, cookie: ["other=1", ...cookies].join("; ") } });
const HOST = "dashboard.pixeocommerce.com";
const signInOf = (req: NextRequest) =>
  req.cookies.getAll().filter(({ name }) => name.startsWith("sb-")).map(({ value }) => value).join("");

test("of two sign-ins in one browser the newest is used, whatever their shape or order", () => {
  const old = session(100, "old");
  const fresh = session(200, "fresh");
  const shapes = (value: string) => [[`sb-x-auth-token=${value}`], parts(value, 2), parts(value, 3)];
  for (const a of shapes(old)) {
    for (const b of shapes(fresh)) {
      for (const cookies of [[...a, ...b], [...b, ...a]]) {
        const req = request(HOST, cookies);
        const { names, settled } = settleSession(req);
        assert.equal(settled, true);
        assert.equal(names.length, new Set(cookies.map((c) => c.split("=")[0])).size);
        assert.equal(signInOf(req), fresh, cookies.join("; "));
        assert.equal(req.cookies.get("other")?.value, "1");
      }
    }
  }
});

test("one sign-in, other domains and unreadable cookies are left alone", () => {
  const one = parts(session(100, "me"), 2);
  assert.deepEqual(settleSession(request(HOST, one)).names, []);
  const twice = [...one, `sb-x-auth-token=${session(200, "me")}`];
  assert.deepEqual(settleSession(request("shop.example.com", twice)).names, []);
  const broken = request(HOST, ["sb-x-auth-token=a", "sb-x-auth-token.0=b"]);
  assert.equal(settleSession(broken).settled, false);
  assert.equal(signInOf(broken), "ab");
});

const signedIn = (expires_at: number, since: number) => {
  const claims = Buffer.from(JSON.stringify({ amr: [{ method: "oauth", timestamp: since }] })).toString("base64url");
  return `base64-${Buffer.from(JSON.stringify({ expires_at, access_token: `h.${claims}.s` })).toString("base64url")}`;
};

test("a sign-in from before this browser signed out is dropped wherever it was kept, a later one is not", () => {
  const out = 1_000_000;
  const mark = `pc-signed-out=${out}`;
  // Renewed long after, but made before signing out.
  const before = signedIn(out + 9000, out - 5000);
  const after = signedIn(out + 3600, out + 5);
  for (const shape of [(v: string) => [`sb-x-auth-token=${v}`], (v: string) => parts(v, 2)]) {
    const alone = request("www.pixeocommerce.com", [mark, ...shape(before)]);
    assert.equal(settleSession(alone).settled, true);
    assert.equal(signInOf(alone), "");
    const kept = request("www.pixeocommerce.com", [mark, ...shape(after)]);
    assert.deepEqual(settleSession(kept).names, []);
    assert.equal(signInOf(kept), after);
    const both = request("www.pixeocommerce.com", [mark, ...shape(before), ...parts(after, 3)]);
    settleSession(both);
    assert.equal(signInOf(both), after);
  }
  // Never signed out here, or our clock runs a little ahead of Supabase's.
  assert.deepEqual(settleSession(request(HOST, [`sb-x-auth-token=${before}`])).names, []);
  assert.deepEqual(settleSession(request(HOST, [mark, `sb-x-auth-token=${signedIn(out + 3600, out - 20)}`])).names, []);
});

test("signing out is marked for all of pixeocommerce.com, and never on a stall's own domain", () => {
  const marked = (host: string) => {
    const response = NextResponse.next();
    markSignedOut(request(host, []), response, 5_000_000);
    return response.cookies.get("pc-signed-out");
  };
  assert.equal(marked("anna.pixeocommerce.com")?.domain, ".pixeocommerce.com");
  assert.equal(marked("anna.pixeocommerce.com")?.value, "5000");
  assert.equal(marked("shop.example.com"), undefined);
});

test("the copy for one host only is removed, and the shared one stays", () => {
  const response = NextResponse.next();
  const req = request(HOST, []);
  writeSessionCookies(req, response, [{ name: "sb-x-auth-token.0", value: "new" }]);
  dropHostOnlyCopies(req, response, ["sb-x-auth-token.0"]);
  const [kept, dropped] = response.headers.getSetCookie();
  assert.match(kept, /=new;.*Domain=\.?pixeocommerce\.com/);
  assert.match(dropped, /=;.*Max-Age=0/);
  assert.doesNotMatch(dropped, /Domain/);
});
