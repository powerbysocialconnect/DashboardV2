import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { ACCESS_COOKIE } from "@/lib/storefront/access";
import { processNewsletterSubscribe } from "@/lib/newsletter/subscribe";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const forwardedFor = request.headers.get("x-forwarded-for");
    const clientIp =
      forwardedFor?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "unknown";

    const admin = createAdminClient();
    const result = await processNewsletterSubscribe(admin, {
      storeId: typeof body?.storeId === "string" ? body.storeId : null,
      subdomain: typeof body?.subdomain === "string" ? body.subdomain : null,
      email: typeof body?.email === "string" ? body.email : "",
      consentText: typeof body?.consentText === "string" ? body.consentText : "",
      sourcePage: typeof body?.sourcePage === "string" ? body.sourcePage : "/",
      honeypot: typeof body?.pc_hp === "string" ? body.pc_hp : null,
      clientIp,
      accessToken: request.cookies.get(ACCESS_COOKIE)?.value || null,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, full: Boolean(result.full) },
        { status: result.statusCode }
      );
    }

    return NextResponse.json({ ok: true, message: result.message });
  } catch {
    return NextResponse.json(
      { error: "Could not save your sign-up right now. Please try again." },
      { status: 500 }
    );
  }
}
