import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { processStorefrontContact } from "@/lib/storefront/contactSubmit";
import { ACCESS_COOKIE, verifyAccessToken } from "@/lib/storefront/access";
import { getEffectiveState, isStorePubliclyAccessible } from "@/lib/stores/storeState";
import { loadContactNeed } from "@/lib/portfolio/loadProjects";

/** The owner's "what do you need" question for a site's contact form (null when not set up). */
export async function GET(request: NextRequest) {
  const storeId = request.nextUrl.searchParams.get("storeId") || "";
  if (!/^[0-9a-f-]{36}$/i.test(storeId)) return NextResponse.json({ need: null });
  // Same access rule as sending a message: public sites, or a password site this visitor unlocked.
  // Offline sites show nothing.
  const admin = createAdminClient();
  const { data: store } = await admin
    .from("stores")
    .select("id, public_status, billing_status, is_disabled, access_mode, storefront_password_version, trial_ends_at, created_at")
    .eq("id", storeId)
    .maybeSingle();
  if (!store) return NextResponse.json({ need: null });
  const state = getEffectiveState(store as any);
  const version = (store as any).storefront_password_version;
  const unlocked =
    state === "password_locked" &&
    typeof version === "number" &&
    (await verifyAccessToken(request.cookies.get(ACCESS_COOKIE)?.value, { storeId, version }));
  if (!isStorePubliclyAccessible(state) && !unlocked) return NextResponse.json({ need: null });
  const need = await loadContactNeed(admin, storeId).catch(() => null);
  return NextResponse.json({ need });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const forwardedFor = request.headers.get("x-forwarded-for");
    const clientIp =
      forwardedFor?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "unknown";

    const admin = createAdminClient();
    const result = await processStorefrontContact(admin, {
      storeId: typeof body?.storeId === "string" ? body.storeId : null,
      subdomain: typeof body?.subdomain === "string" ? body.subdomain : null,
      name: String(body?.name || ""),
      email: String(body?.email || ""),
      message: String(body?.message || ""),
      // Only the hidden pc_hp field counts as the bot trap. Browsers autofill a field named "website" with the visitor's own address, so that name is no longer read.
      honeypot: typeof body?.pc_hp === "string" ? body.pc_hp : null,
      need: body?.need,
      clientIp,
      accessToken: request.cookies.get(ACCESS_COOKIE)?.value || null,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to submit contact form" },
      { status: 500 }
    );
  }
}
