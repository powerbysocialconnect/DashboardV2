import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isDevLoginEnabled } from "@/lib/dev-login/locks";
import { DEV_SIGNED_OUT_COOKIE } from "@/lib/dev-login/constants";
import { decideDevRoute } from "@/lib/dev-login/routing";
import { buildLoginRedirectSearch } from "@/lib/auth/callbackNext";

const onPlatform = (request: Request) => {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  return host === "pixeocommerce.com" || host.endsWith(".pixeocommerce.com");
};

export type SessionCookie = { name: string; value: string; options?: Record<string, unknown> };

/** On pixeocommerce.com and every subdomain the sign-in is one shared cookie. */
export function writeSessionCookies(request: Request, response: NextResponse, cookies: SessionCookie[]) {
  const shared = onPlatform(request)
    ? { domain: ".pixeocommerce.com", path: "/", sameSite: "lax" as const, secure: true }
    : {};
  for (const { name, value, options } of cookies) response.cookies.set(name, value, { ...options, ...shared });
}

const SESSION_NAME = /^sb-.+-auth-token(\.\d+)?$/;

/** Sign-in cookies the browser sent twice: one for this host only, from an older Google sign-in, and the shared one. */
export function doubledSessionCookies(request: Request): string[] {
  if (!onPlatform(request)) return [];
  const names = (request.headers.get("cookie") ?? "").split(";").map((part) => part.split("=")[0].trim());
  return [...new Set(names.filter((name, i) => SESSION_NAME.test(name) && names.indexOf(name) !== i))];
}

/**
 * Removes the copies that belong to this host only. A stale copy makes the browser renew a used-up sign-in, and
 * Supabase then ends the whole sign-in. Call last: writing cookies through response.cookies would undo it.
 */
export function dropHostOnlyCopies(request: Request, response: NextResponse, names: string[]) {
  if (!onPlatform(request)) return;
  for (const name of names) response.headers.append("Set-Cookie", `${name}=; Path=/; Max-Age=0; Secure; SameSite=Lax`);
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: SessionCookie[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          writeSessionCookies(request, supabaseResponse, cookiesToSet);
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // Local dev only: when every dev-login lock passes, a signed-out visit goes
  // straight to the local sign-in instead of a password form.
  if (!user && isDevLoginEnabled(request.headers)) {
    const decision = decideDevRoute({
      pathname,
      searchParams: request.nextUrl.searchParams,
      signedOutBefore:
        request.cookies.get(DEV_SIGNED_OUT_COOKIE)?.value === "1",
    });
    if (decision?.kind === "pass") {
      return NextResponse.next();
    }
    if (decision?.kind === "redirect") {
      const url = request.nextUrl.clone();
      url.pathname = decision.pathname;
      url.search = decision.search;
      return NextResponse.redirect(url);
    }
  }

  if (
    !user &&
    (pathname.startsWith("/admin") || pathname.startsWith("/dashboard"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = buildLoginRedirectSearch(pathname, request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
