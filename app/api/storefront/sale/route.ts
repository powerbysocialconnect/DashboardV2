import { NextRequest, NextResponse } from "next/server";
import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { storeHasSale } from "@/lib/menus/saleCheck";

/**
 * Does this store run a sale right now? Asked by the Beauty Klub header on pages that carry
 * no product list. Same access rules as the storefront pages (published stores, or the owner's
 * preview), answered from the whole catalogue, never cached.
 */
export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  const subdomain = (request.nextUrl.searchParams.get("subdomain") || "").trim().slice(0, 63);
  if (!subdomain) return NextResponse.json({ hasSale: null }, { status: 400, headers });
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return NextResponse.json({ hasSale: null }, { status: 404, headers });
  if (access.isSiteMode) return NextResponse.json({ hasSale: false }, { headers });
  const hasSale = await storeHasSale(access.client, access.store.id);
  return NextResponse.json({ hasSale }, { headers });
}
