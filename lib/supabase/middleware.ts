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

/** When this browser last signed out, for every pixeocommerce.com address. */
const SIGNED_OUT_COOKIE = "pc-signed-out";
/** Our clock and Supabase's can differ a little. A sign-in made right after signing out must not be dropped. */
const CLOCK_SECONDS = 60;

/**
 * A page can only remove cookies for its own address. An older sign-in kept for another one, such as www, is
 * recognised by this mark and removed when that address is opened (settleSession).
 */
export function markSignedOut(request: Request, response: NextResponse, now = Date.now()) {
  if (!onPlatform(request)) return;
  response.cookies.set(SIGNED_OUT_COOKIE, String(Math.floor(now / 1000)), {
    domain: ".pixeocommerce.com",
    path: "/",
    sameSite: "lax",
    secure: true,
    httpOnly: true,
    maxAge: 400 * 86_400,
  });
}

/** When a sign-in cookie runs out and when its person signed in, in seconds. Null when it cannot be read. */
const readSession = (value: string): { end: number; since: number } | null => {
  try {
    const text = decodeURIComponent(value);
    const json = text.startsWith("base64-") ? Buffer.from(text.slice(7), "base64url").toString("utf8") : text;
    const session = JSON.parse(json);
    const end = Number(session.expires_at) || 0;
    return end ? { end, since: signedInAt(session.access_token) } : null;
  } catch {
    return null;
  }
};

/** Renewing a sign-in keeps this time. Without one, the sign-in counts as new. */
const signedInAt = (accessToken: unknown): number => {
  try {
    const { amr } = JSON.parse(Buffer.from(String(accessToken).split(".")[1], "base64url").toString("utf8"));
    const times = (amr as { timestamp?: number }[]).map(({ timestamp }) => Number(timestamp)).filter(Boolean);
    return times.length ? Math.max(...times) : Infinity;
  } catch {
    return Infinity;
  }
};

/**
 * The browser can hold two sign-ins: one for this host only, from an older Google sign-in, and the shared one. Each
 * is one cookie, or several numbered parts when it is long. Leaves only the newest in the request, and none from
 * before this browser signed out. Returns every sign-in cookie name involved, or none when there is nothing to do.
 */
export function settleSession(request: NextRequest): { names: string[]; settled: boolean } {
  const none = { names: [], settled: false };
  if (!onPlatform(request)) return none;
  const sent = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => ({ name: part.split("=")[0].trim(), value: part.slice(part.indexOf("=") + 1).trim() }))
    .filter(({ name }) => SESSION_NAME.test(name));
  const names = [...new Set(sent.map(({ name }) => name))];
  const isPart = (name: string) => /\.\d+$/.test(name);
  const mixed = names.some(isPart) && !names.every(isPart);
  const doubled = names.length !== sent.length || mixed;
  const signedOutAt = Number(request.cookies.get(SIGNED_OUT_COOKIE)?.value) || 0;
  if (!names.length || (!doubled && !signedOutAt)) return none;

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
  const readable = candidates.flatMap((cookies) => {
    const session = readSession(cookies.map(({ value }) => value).join(""));
    return session ? [{ cookies, ...session }] : [];
  });
  const current = readable.filter(({ since }) => since >= signedOutAt - CLOCK_SECONDS);
  if (!doubled && (current.length || !readable.length)) return none;
  if (!readable.length) return { names, settled: false };
  const newest = current.sort((a, b) => b.end - a.end)[0];

  for (const name of names) request.cookies.delete(name);
  for (const { name, value } of newest?.cookies ?? []) request.cookies.set(name, decodeURIComponent(value));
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
