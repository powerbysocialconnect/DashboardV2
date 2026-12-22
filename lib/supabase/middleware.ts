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

const sessionEnd = (value: string): number => {
  try {
    const text = decodeURIComponent(value);
    const json = text.startsWith("base64-") ? Buffer.from(text.slice(7), "base64url").toString("utf8") : text;
    return Number(JSON.parse(json).expires_at) || 0;
  } catch {
    return 0;
  }
};

/**
 * The browser can hold two sign-ins: one for this host only, from an older Google sign-in, and the shared one. Each
 * is one cookie, or several numbered parts when it is long. Leaves only the newest in the request.
 * Returns every sign-in cookie name involved, or none when there is just one sign-in.
 */
export function settleDoubledSession(request: NextRequest): { names: string[]; settled: boolean } {
  const none = { names: [], settled: false };
  if (!onPlatform(request)) return none;
  const sent = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => ({ name: part.split("=")[0].trim(), value: part.slice(part.indexOf("=") + 1).trim() }))
    .filter(({ name }) => SESSION_NAME.test(name));
  const names = [...new Set(sent.map(({ name }) => name))];
  const isPart = (name: string) => /\.\d+$/.test(name);
  const mixed = names.some(isPart) && !names.every(isPart);
  if (names.length === sent.length && !mixed) return none;

  const candidates = sent.filter(({ name }) => !isPart(name)).map((cookie) => [cookie]);
  const base = names[0].replace(/\.\d+$/, "");
  for (const list of [sent, [...sent].reverse()]) {
    const parts: typeof sent = [];
    for (;;) {
      const next = list.find(({ name }) => name === `${base}.${parts.length}`);
      if (!next) break;
      parts.push(next);
      // The two can have different numbers of parts. Only a complete one can be read.
      candidates.push([...parts]);
    }
  }
  const newest = candidates
    .map((cookies) => ({ cookies, end: sessionEnd(cookies.map(({ value }) => value).join("")) }))
    .reduce((best, next) => (next.end > best.end ? next : best));
  if (!newest.end) return { names, settled: false };

  for (const name of names) request.cookies.delete(name);
  for (const { name, value } of newest.cookies) request.cookies.set(name, decodeURIComponent(value));
  return { names, settled: true };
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
