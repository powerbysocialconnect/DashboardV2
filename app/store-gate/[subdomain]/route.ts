import { NextRequest, NextResponse } from "next/server";
import type { StoreGateState } from "@/components/storefront/StoreGatePage";
import { renderStoreGateHtml } from "@/lib/storefront/renderStoreGateHtml";

export const dynamic = "force-dynamic";

const VALID_GATE_STATES = new Set<StoreGateState>([
  "disabled",
  "suspended_unpaid",
  "paused_full",
  "trashed",
]);

function buildGateResponse(request: NextRequest, headOnly = false): NextResponse {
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

  const html = renderStoreGateHtml({ state, publicNoticeCopy });
  return new NextResponse(html, { status, headers });
}

export async function GET(request: NextRequest) {
  return buildGateResponse(request, false);
}

export async function HEAD(request: NextRequest) {
  return buildGateResponse(request, true);
}
