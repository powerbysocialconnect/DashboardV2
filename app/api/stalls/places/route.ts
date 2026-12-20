import { NextRequest, NextResponse } from "next/server";
import { searchPlaces } from "@/lib/stalls/places/search";
import { parseStallCountry } from "@/lib/stalls/places/countries";

export const runtime = "nodejs";

/**
 * GET /api/stalls/places?country=GB&q=lon
 * Up to 8 city suggestions for stall setup, from the GeoNames cities5000 list (CC-BY 4.0).
 * Public and read-only: it only echoes place names, and the list never leaves the server.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (!parseStallCountry(params.get("country"))) {
    return NextResponse.json({ error: "Choose a country first." }, { status: 400 });
  }
  const places = searchPlaces(params.get("country"), params.get("q"));
  return NextResponse.json({ places }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
