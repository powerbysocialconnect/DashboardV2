import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  canAcceptMagicLinkTokenHash,
  sanitizeCallbackNextPath,
} from "@/lib/auth/callbackNext";

/**
 * Auth redirect target — exchanges an OAuth PKCE code for a session cookie.
 * On the dedicated TEST Supabase project only, also verifies a single-use
 * `type=magiclink` `token_hash` for local `preview:login`.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const rawType = requestUrl.searchParams.get("type");
  const safeNext = sanitizeCallbackNextPath(requestUrl.searchParams.get("next"));
  const origin = requestUrl.origin;

  const allowMagicLink =
    Boolean(tokenHash) &&
    canAcceptMagicLinkTokenHash(process.env.NEXT_PUBLIC_SUPABASE_URL, rawType);

  if (!code && !allowMagicLink) {
    return NextResponse.redirect(`${origin}/login?error=auth`);
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options as any)
            );
          } catch {
            // Cookie set can fail in some edge contexts; session may still propagate via middleware
          }
        },
      },
    }
  );

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({
        token_hash: tokenHash!,
        type: "magiclink",
      });

  if (error) {
    return NextResponse.redirect(`${origin}/login?error=auth`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(`${origin}/login`);
  }

  if (safeNext) {
    return NextResponse.redirect(`${origin}${safeNext}`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  const dest = profile?.is_admin ? "/admin" : "/dashboard";
  return NextResponse.redirect(`${origin}${dest}`);
}
