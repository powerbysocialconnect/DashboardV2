import { NextRequest, NextResponse } from "next/server";
import {
  extractClientIp,
  PublicDomainCheckError,
  publicDomainCorsHeaders,
  publicDomainRateOk,
  runPublicDomainCheck,
} from "@/lib/stalls/publicDomainCheck";

export const runtime = "nodejs";

export function OPTIONS(request: NextRequest) {
  const origin = request.headers.get("origin");
  return new NextResponse(null, {
    status: 204,
    headers: publicDomainCorsHeaders(origin),
  });
}

/**
 * GET /api/public/domain-check?q=mybrand
 * Public read-only availability and price check for stall domains (.com, .co.uk, .uk, .shop, .store).
 * Reuses rdapProbe and the stall price table. Rate-limited per IP. CORS limited to www.pixeocommerce.com.
 */
export async function GET(request: NextRequest) {
  const headers = publicDomainCorsHeaders(request.headers.get("origin"));
  const ip = extractClientIp(request.headers);
  if (!publicDomainRateOk(ip)) {
    return NextResponse.json(
      { error: "Too many searches. Please wait a minute and try again.", code: "RATE_LIMITED" },
      { status: 429, headers }
    );
  }
  const q = request.nextUrl.searchParams.get("q") ?? "";
  try {
    const out = await runPublicDomainCheck(q);
    return NextResponse.json(out, { headers });
  } catch (err) {
    if (err instanceof PublicDomainCheckError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status, headers });
    }
    console.error("[public-domain-check] unexpected", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "We could not check right now. Please try again." },
      { status: 500, headers }
    );
  }
}
