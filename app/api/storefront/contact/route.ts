import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { processStorefrontContact } from "@/lib/storefront/contactSubmit";
import { ACCESS_COOKIE } from "@/lib/storefront/access";
import { loadContactNeed } from "@/lib/portfolio/loadProjects";

/** The owner's "what do you need" question for a site's contact form (null when not set up). */
export async function GET(request: NextRequest) {
  const storeId = request.nextUrl.searchParams.get("storeId") || "";
  if (!/^[0-9a-f-]{36}$/i.test(storeId)) return NextResponse.json({ need: null });
  // Read with the visitor's own access rules, so offline sites show nothing.
  const need = await loadContactNeed(await createServerSupabaseClient(), storeId).catch(() => null);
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
      honeypot: typeof body?.website === "string" ? body.website : null,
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
