import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createAdminClient } from "@/lib/supabase/server";
import { sanitizeCallbackNextPath } from "@/lib/auth/callbackNext";
import { isDevLoginEnabled } from "@/lib/dev-login/locks";
import {
  DEV_SIGNED_OUT_COOKIE,
  DEV_LOGIN_DEFAULT_EMAIL,
  DEV_LOGIN_DEFAULT_TO,
} from "@/lib/dev-login/constants";

export const dynamic = "force-dynamic";

const SUBDOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function notFound() {
  return new NextResponse("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Local-only sign-in. Creates a single-use magic link on the server and verifies
 * it here, so the token never appears in a URL, a log or the page.
 *
 *   /dev-login                 signs in as super@pixeocommerce.local, to /dashboard
 *   /dev-login?store=<name>    signs in as that test store's owner
 *   /dev-login?to=/admin       sets the post-sign-in path (safe paths only)
 *   /dev-login?manual=1       the "Open local dashboard" button after a sign-out
 */
export async function GET(request: NextRequest) {
  if (!isDevLoginEnabled(request.headers)) {
    return notFound();
  }

  const url = new URL(request.url);
  const origin = url.origin;
  const manual = url.searchParams.get("manual") === "1";
  const store = (url.searchParams.get("store") || "").trim().toLowerCase();
  const to = sanitizeCallbackNextPath(url.searchParams.get("to")) ?? DEV_LOGIN_DEFAULT_TO;

  // After a manual sign-out, automatic sign-in stays off until the button is used.
  const signedOutBefore = request.cookies.get(DEV_SIGNED_OUT_COOKIE)?.value === "1";
  if (!manual && signedOutBefore) {
    return NextResponse.redirect(`${origin}/login?local=1`);
  }

  const admin = createAdminClient();
  let email = DEV_LOGIN_DEFAULT_EMAIL;

  if (store) {
    if (!SUBDOMAIN_PATTERN.test(store)) {
      return NextResponse.redirect(`${origin}/login?local=1&error=store`);
    }
    const { data: row } = await admin
      .from("stores")
      .select("owner_id")
      .eq("subdomain", store)
      .maybeSingle();
    if (!row?.owner_id) {
      return NextResponse.redirect(`${origin}/login?local=1&error=store`);
    }
    const { data: owner } = await admin.auth.admin.getUserById(row.owner_id);
    if (!owner?.user?.email) {
      return NextResponse.redirect(`${origin}/login?local=1&error=store`);
    }
    email = owner.user.email;
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  const tokenHash = link?.properties?.hashed_token;
  if (linkError || !tokenHash) {
    return NextResponse.redirect(`${origin}/login?local=1&error=auth`);
  }

  const response = NextResponse.redirect(new URL(to, origin));
  if (manual) {
    response.cookies.set(DEV_SIGNED_OUT_COOKIE, "", { path: "/", maxAge: 0 });
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options as any)
          );
        },
      },
    }
  );

  const { error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "magiclink",
  });
  if (verifyError) {
    return NextResponse.redirect(`${origin}/login?local=1&error=auth`);
  }

  return response;
}
