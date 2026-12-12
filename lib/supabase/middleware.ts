import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isDevLoginEnabled } from "@/lib/dev-login/locks";
import { DEV_SIGNED_OUT_COOKIE } from "@/lib/dev-login/constants";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  const isProdDomain =
    host === "pixeocommerce.com" || host.endsWith(".pixeocommerce.com");

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(
              name,
              value,
              (isProdDomain
                ? {
                    ...options,
                    domain: ".pixeocommerce.com",
                    path: "/",
                    sameSite: "lax",
                    secure: true,
                  }
                : options) as any
            )
          );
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
    const signedOutBefore =
      request.cookies.get(DEV_SIGNED_OUT_COOKIE)?.value === "1";
    const isLogin = pathname === "/login";
    const wantsForm = request.nextUrl.searchParams.get("form") === "1";
    const isProtected =
      pathname.startsWith("/admin") || pathname.startsWith("/dashboard");

    if (isLogin && !wantsForm) {
      if (signedOutBefore) {
        if (request.nextUrl.searchParams.get("local") === "1") {
          return NextResponse.next();
        }
        const url = request.nextUrl.clone();
        url.search = "?local=1";
        return NextResponse.redirect(url);
      }
      const url = request.nextUrl.clone();
      url.pathname = "/dev-login";
      url.search = "";
      return NextResponse.redirect(url);
    }
    if (isProtected) {
      const url = request.nextUrl.clone();
      if (signedOutBefore) {
        url.pathname = "/login";
        url.search = "?local=1";
      } else {
        url.pathname = "/dev-login";
        url.search = `?to=${encodeURIComponent(pathname)}`;
      }
      return NextResponse.redirect(url);
    }
  }

  if (
    !user &&
    (pathname.startsWith("/admin") || pathname.startsWith("/dashboard"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
