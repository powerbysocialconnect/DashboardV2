#!/usr/bin/env node
/**
 * Safe read-only check for Vercel Registrar API token access.
 * Verifies VERCEL_AUTH_TOKEN (and optional VERCEL_TEAM_ID) can read
 * /v1/registrar/domains/{domain}/availability and /price.
 *
 * NEVER calls /buy, NEVER charges anything, and NEVER prints token values.
 * Note: read access alone does not prove a card is on file in Vercel team billing;
 * confirm the default payment method in Vercel Dashboard -> Team Settings -> Billing.
 */

const token = process.env.VERCEL_AUTH_TOKEN;
const teamId = process.env.VERCEL_TEAM_ID;
const probe = process.argv[2] || "example-pixeo-scope-check.com";

if (!token) {
  console.error("VERCEL_AUTH_TOKEN is not set.");
  process.exit(1);
}

const query = teamId ? `?teamId=${encodeURIComponent(teamId)}` : "";

async function get(path) {
  const sep = path.includes("?") && query ? "&" : "";
  const url = `https://api.vercel.com${path}${sep ? query.replace("?", "&") : query}`;
  const res = await fetch(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, body };
}

(async () => {
  const avail = await get(`/v1/registrar/domains/${encodeURIComponent(probe)}/availability`);
  const price = await get(`/v1/registrar/domains/${encodeURIComponent(probe)}/price?years=1`);

  console.log(
    JSON.stringify(
      {
        probe,
        teamIdSet: Boolean(teamId),
        availability: { status: avail.status, ok: avail.ok, available: avail.body?.available ?? null, error: avail.body?.error?.code ?? null },
        price: {
          status: price.status,
          ok: price.ok,
          purchasePriceUsd: price.body?.purchasePrice ?? null,
          renewalPriceUsd: price.body?.renewalPrice ?? null,
          error: price.body?.error?.code ?? null,
        },
        note: "Read-only check only. Confirm team billing card and registrar-write scope in Vercel Dashboard.",
      },
      null,
      2
    )
  );

  if (!avail.ok || !price.ok) process.exit(1);
})();
