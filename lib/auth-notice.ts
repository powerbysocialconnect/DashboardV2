export type AuthNoticeKind = "signed_out" | "welcome";

const AUTH_NOTICE_KEY = "pxc_auth_notice";

export function setAuthNotice(kind: AuthNoticeKind): void {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(AUTH_NOTICE_KEY, kind);
  } catch {
    // Storage may be disabled in private browsing; authentication still works.
  }
}

export function announceAuthNotice(kind: AuthNoticeKind): void {
  setAuthNotice(kind);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("pxc-auth-notice"));
  }
}

export function takeAuthNotice(): AuthNoticeKind | null {
  if (typeof window === "undefined") return null;

  try {
    const notice = window.sessionStorage.getItem(AUTH_NOTICE_KEY);
    window.sessionStorage.removeItem(AUTH_NOTICE_KEY);
    return notice === "signed_out" || notice === "welcome" ? notice : null;
  } catch {
    return null;
  }
}

export function clearAuthNotice(): void {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.removeItem(AUTH_NOTICE_KEY);
  } catch {
    // Storage may be disabled in private browsing.
  }
}
