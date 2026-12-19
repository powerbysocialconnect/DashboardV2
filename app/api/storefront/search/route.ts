import { NextRequest, NextResponse } from "next/server";
import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { searchStoreProducts } from "@/lib/storefront/searchProducts";

/**
 * Store search for every theme and page: asks the database, scoped to one store's active and
 * visible products. Same access rules as the storefront pages (published stores, or the
 * owner's preview). Never cached.
 */
export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  const params = request.nextUrl.searchParams;
  const subdomain = (params.get("subdomain") || "").trim().slice(0, 63);
  if (!subdomain) return NextResponse.json({ error: "Missing store." }, { status: 400, headers });
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return NextResponse.json({ error: "Store not found." }, { status: 404, headers });
  if (access.isSiteMode) return NextResponse.json({ products: [], total: 0 }, { headers });
  const page = await searchStoreProducts(access.client, access.store.id, params.get("q"), {
    limit: params.get("limit"),
    offset: params.get("offset"),
  });
  if (!page) return NextResponse.json({ error: "Search is not available right now." }, { status: 502, headers });
  return NextResponse.json(page, { headers });
}
