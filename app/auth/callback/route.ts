import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { dropHostOnlyCopies, writeSessionCookies, type SessionCookie } from "@/lib/supabase/middleware";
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
  // The same shared cookie as every other sign-in, so stalls and www. see it too.
  let written: SessionCookie[] = [];
  const goTo = (path: string) => {
    const response = NextResponse.redirect(`${origin}${path}`);
    writeSessionCookies(request, response, written);
    dropHostOnlyCopies(request, response, written.map(({ name }) => name));
    return response;
  };
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: SessionCookie[]) {
          const names = new Set(cookiesToSet.map(({ name }) => name));
          written = [...written.filter(({ name }) => !names.has(name)), ...cookiesToSet];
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
    return goTo("/login?error=auth");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return goTo("/login");
  }

  if (safeNext) {
    return goTo(safeNext);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  const dest = profile?.is_admin ? "/admin" : "/dashboard";
  return goTo(dest);
}
