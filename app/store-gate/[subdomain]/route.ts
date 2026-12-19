import { NextRequest, NextResponse } from "next/server";
import type { StoreGateState } from "@/components/storefront/StoreGatePage";
import { renderStoreGateHtml } from "@/lib/storefront/renderStoreGateHtml";
import { createAdminClient } from "@/lib/supabase/server";
import { isSiteModeStore } from "@/lib/themes/siteMode";

export const dynamic = "force-dynamic";

const VALID_GATE_STATES = new Set<StoreGateState>([
  "disabled",
  "suspended_unpaid",
  "paused_full",
  "trashed",
]);

/** Websites (site mode) get "website" wording. Any lookup failure falls back to store wording. */
async function lookupIsWebsite(subdomain: string): Promise<boolean> {
  if (!/^[a-z0-9-]{1,63}$/i.test(subdomain)) return false;
  try {
    const { data } = await createAdminClient()
      .from("stores")
      .select("current_plan_name, branding")
      .eq("subdomain", subdomain.toLowerCase())
      .maybeSingle();
    return isSiteModeStore(data);
  } catch {
    return false;
  }
}

async function buildGateResponse(
  request: NextRequest,
  subdomain: string,
  headOnly = false
): Promise<NextResponse> {
  const rawState = request.nextUrl.searchParams.get("state") as StoreGateState | null;
  const state: StoreGateState =
    rawState && VALID_GATE_STATES.has(rawState) ? rawState : "disabled";

  const publicNoticeCopy =
    state === "paused_full" ? request.nextUrl.searchParams.get("notice") : null;

  const status = state === "trashed" ? 410 : 503;
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
  });
  if (status === 503) {
    headers.set("Retry-After", "3600");
  }

  if (headOnly) {
    return new NextResponse(null, { status, headers });
  }

  const html = renderStoreGateHtml({
    state,
    publicNoticeCopy,
    isWebsite: await lookupIsWebsite(subdomain),
  });
  return new NextResponse(html, { status, headers });
}

type GateContext = { params: Promise<{ subdomain: string }> };

export async function GET(request: NextRequest, { params }: GateContext) {
  return buildGateResponse(request, (await params).subdomain, false);
}

export async function HEAD(request: NextRequest, { params }: GateContext) {
  return buildGateResponse(request, (await params).subdomain, true);
}
