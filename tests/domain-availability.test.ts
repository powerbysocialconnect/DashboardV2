import test from "node:test";
import assert from "node:assert/strict";
import { createRdapProbe, FALLBACK_RDAP_SERVERS, resolveRdapBase } from "@/lib/stalls/domainAvailability";

const BOOTSTRAP = {
  services: [
    [["com"], ["https://rdap.verisign.com/com/v1/"]],
    [["uk"], ["https://rdap.nominet.uk/uk/"]],
    [["shop"], ["https://rdap.gmoregistry.net/rdap/"]],
    [["store"], ["https://rdap.radix.host/rdap/"]],
  ],
};

test("resolveRdapBase maps all 5 stall endings directly to registry RDAP servers", () => {
  assert.equal(resolveRdapBase("google.com", FALLBACK_RDAP_SERVERS), "https://rdap.verisign.com/com/v1/");
  assert.equal(resolveRdapBase("google.co.uk", FALLBACK_RDAP_SERVERS), "https://rdap.nominet.uk/uk/");
  assert.equal(resolveRdapBase("google.uk", FALLBACK_RDAP_SERVERS), "https://rdap.nominet.uk/uk/");
  assert.equal(resolveRdapBase("google.shop", FALLBACK_RDAP_SERVERS), "https://rdap.gmoregistry.net/rdap/");
  assert.equal(resolveRdapBase("google.store", FALLBACK_RDAP_SERVERS), "https://rdap.radix.host/rdap/");
});

test("createRdapProbe returns taken (200), available (404), unconfirmed (5xx and timeout)", async () => {
  const calls: string[] = [];
  const cacheRef = { current: null };
  const fakeFetch: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("data.iana.org/rdap/dns.json")) {
      return new Response(JSON.stringify(BOOTSTRAP), { status: 200 });
    }
    if (url.endsWith("/domain/taken.com")) return new Response("{}", { status: 200 });
    if (url.endsWith("/domain/free.co.uk")) return new Response("{}", { status: 404 });
    if (url.endsWith("/domain/err.shop")) return new Response("server error", { status: 503 });
    if (url.includes("cloudflare-dns.com/dns-query?name=err.shop")) return new Response("error", { status: 500 });
    if (url.endsWith("/domain/slow.store")) throw new DOMException("Timed out", "TimeoutError");
    return new Response("", { status: 429 });
  };

  const probe = createRdapProbe({ fetchImpl: fakeFetch, cacheRef, shopRetryDelayMs: 0, now: () => 1_000_000 });
  assert.equal(await probe("taken.com"), "taken");
  assert.equal(await probe("free.co.uk"), "available");
  assert.equal(await probe("err.shop"), "unconfirmed");
  assert.equal(await probe("slow.store"), "unconfirmed");

  // Bootstrap file should be fetched only once across the 4 checks (cached 24h).
  const bootstrapCalls = calls.filter((u) => u.includes("data.iana.org/rdap/dns.json"));
  assert.equal(bootstrapCalls.length, 1);
  // .shop retries RDAP once before falling back to DoH.
  const shopRdapCalls = calls.filter((u) => u.endsWith("/domain/err.shop"));
  assert.equal(shopRdapCalls.length, 2);
  // Must hit registry directly, never rdap.org.
  assert.equal(calls.some((u) => u.includes("rdap.org")), false);
});

test("createRdapProbe retries .shop once and falls back to Cloudflare DoH NS only for taken", async () => {
  const calls: string[] = [];
  let retryAttempt = 0;
  const cacheRef = { current: null };
  const fakeFetch: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("data.iana.org/rdap/dns.json")) {
      return new Response(JSON.stringify(BOOTSTRAP), { status: 200 });
    }
    if (url.endsWith("/domain/retryok.shop")) {
      retryAttempt += 1;
      if (retryAttempt === 1) throw new DOMException("Timed out", "TimeoutError");
      return new Response("{}", { status: 404 });
    }
    if (url.endsWith("/domain/google.shop")) {
      return new Response("{}", { status: 429 });
    }
    if (url.includes("cloudflare-dns.com/dns-query?name=google.shop&type=NS")) {
      return new Response(
        JSON.stringify({ Status: 0, Answer: [{ name: "google.shop", type: 2, data: "ns1.google.com." }] }),
        { status: 200 }
      );
    }
    if (url.endsWith("/domain/maybe-free.shop")) {
      return new Response("{}", { status: 429 });
    }
    if (url.includes("cloudflare-dns.com/dns-query?name=maybe-free.shop&type=NS")) {
      return new Response(JSON.stringify({ Status: 3 }), { status: 200 });
    }
    return new Response("{}", { status: 500 });
  };

  const probe = createRdapProbe({ fetchImpl: fakeFetch, cacheRef, shopRetryDelayMs: 0, now: () => 1_000_000 });
  assert.equal(await probe("retryok.shop"), "available");
  assert.equal(await probe("google.shop"), "taken");
  // DNS NXDOMAIN must NEVER return "available".
  assert.equal(await probe("maybe-free.shop"), "unconfirmed");
});

test("createRdapProbe falls back to built-in map when IANA bootstrap fails", async () => {
  const cacheRef = { current: null };
  const fakeFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes("data.iana.org")) throw new Error("network down");
    assert.ok(url.startsWith("https://rdap.verisign.com/com/v1/domain/"));
    return new Response("{}", { status: 404 });
  };
  const probe = createRdapProbe({ fetchImpl: fakeFetch, cacheRef, now: () => 1_000_000 });
  assert.equal(await probe("brandnew12345.com"), "available");
});
