import { isLocalHostHeader } from "@/lib/dev-login/locks";
/**
 * Routing for the local dev sign-in, kept pure so it can be unit-tested.
 * Used by the middleware only when every dev-login lock passes.
 */

export interface DevRouteInput {
  pathname: string;
  searchParams: URLSearchParams;
  /** True after a manual sign-out (pxc_dev_signed_out cookie). */
  signedOutBefore: boolean;
}

export type DevRouteDecision =
  | { kind: "pass" }
  | { kind: "redirect"; pathname: string; search: string };

/** Errors that /dev-login can send back to /login?local=1&error=... */
export const DEV_LOGIN_ERROR_MESSAGES: Record<string, string> = {
  store: "We could not find that test store.",
  auth: "Local sign-in did not work. Try again.",
};

export function devLoginErrorMessage(code: string | null): string | null {
  if (!code) return null;
  return DEV_LOGIN_ERROR_MESSAGES[code] ?? "Local sign-in did not work. Try again.";
}

/**
 * Returns null when the request is not a dev sign-in case (the normal /login
 * and protected-route rules apply). Otherwise says whether to let the page
 * through or where to send it.
 *
 * Rule: /login that already carries local=1 or an error always shows the local
 * page. It never redirects back to /dev-login, so a failed sign-in cannot loop
 * or fall back to signing in as the default user.
 */
export function decideDevRoute(input: DevRouteInput): DevRouteDecision | null {
  const { pathname, searchParams, signedOutBefore } = input;
  const isLogin = pathname === "/login";
  const wantsForm = searchParams.get("form") === "1";
  const isProtected = pathname.startsWith("/admin") || pathname.startsWith("/dashboard");

  if (isLogin && !wantsForm) {
    const showsLocalPage = searchParams.get("local") === "1" || searchParams.has("error");
    if (showsLocalPage) return { kind: "pass" };
    if (signedOutBefore) return { kind: "redirect", pathname: "/login", search: "?local=1" };
    return { kind: "redirect", pathname: "/dev-login", search: "" };
  }

  if (isProtected) {
    if (signedOutBefore) return { kind: "redirect", pathname: "/login", search: "?local=1" };
    return {
      kind: "redirect",
      pathname: "/dev-login",
      search: `?to=${encodeURIComponent(pathname)}`,
    };
  }

  return null;
}

/**
 * Client-side check for the login page: only a local host may show the local
 * sign-in view. A live /login?error=auth (for example from the auth callback)
 * keeps the normal sign-in form.
 */
export function isLocalLoginView(hostname: string, searchParams: URLSearchParams): boolean {
  const localHost = isLocalHostHeader(hostname);
  return localHost && (searchParams.get("local") === "1" || searchParams.has("error"));
}
