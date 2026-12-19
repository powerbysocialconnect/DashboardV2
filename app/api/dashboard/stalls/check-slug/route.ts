import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { validateStallSlug } from "@/lib/stalls/slug";

/**
 * GET /api/dashboard/stalls/check-slug?slug=replayrack&excludeStoreId=...
 * Checks whether a free `name.pixeocommerce.com` stall link is valid and available.
 */
export async function GET(request: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ available: false, error: "Please sign in first." }, { status: 401 });
  }

  const rawSlug = request.nextUrl.searchParams.get("slug") || "";
  const excludeStoreId = request.nextUrl.searchParams.get("excludeStoreId") || "";

  const checked = validateStallSlug(rawSlug);
  if (!checked.valid) {
    return NextResponse.json({
      available: false,
      slug: checked.slug,
      error: checked.error,
    });
  }

  const admin = createAdminClient();
  let query = admin
    .from("stores")
    .select("id")
    .eq("subdomain", checked.slug)
    .limit(1);

  if (excludeStoreId) {
    query = query.neq("id", excludeStoreId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ available: false, slug: checked.slug, error: "Could not check availability." }, { status: 500 });
  }

  const taken = Array.isArray(data) && data.length > 0;
  return NextResponse.json({
    available: !taken,
    slug: checked.slug,
    url: `${checked.slug}.pixeocommerce.com`,
    error: taken ? "That stall link is already taken. Try another." : undefined,
  });
}
