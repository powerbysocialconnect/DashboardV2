/**
 * Rules for "Add to Home Screen" in the owner dashboard.
 * Only dashboard screens may carry the manifest, icon or prompt. Public sites and theme previews never do.
 */

export const OWNER_MANIFEST_HREF = "/owner-app.webmanifest";
export const OWNER_APPLE_ICON_HREF = "/owner-app/apple-touch-icon.png";
export const OWNER_APP_NAME = "PixeoCommerce";
export const OWNER_THEME_COLOR = "#FFFFFF";
export const CARD_DISMISSED_KEY = "pc-owner-home-screen-card-dismissed";

/** The only paths that may carry the home screen tags: the owner dashboard itself. */
export function isOwnerAppPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === "/dashboard" || pathname.startsWith("/dashboard/");
}

/** The first screen of each shell. The card lives here and the back bar hides here. */
export function isOwnerHomePath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return clean === "/dashboard" || clean === "/dashboard/stall";
}

/** Where the back bar goes when the app has no earlier screen to return to. */
export function ownerHomeFor(pathname: string | null | undefined): string {
  return pathname && (pathname === "/dashboard/stall" || pathname.startsWith("/dashboard/stall/"))
    ? "/dashboard/stall"
    : "/dashboard";
}

export type InstallMode =
  /** Already opened from the home screen, or not a phone: show nothing. */
  | "hidden"
  /** Android browser gave us the real install prompt. */
  | "prompt"
  /** Android browser without a prompt yet: show the menu steps. */
  | "android-steps"
  /** iPhone: no prompt exists, show the Share steps. */
  | "ios-steps"
  /** A browser inside another app (Instagram, Facebook, a web view): cannot add to the home screen. */
  | "unsupported";

export type PhoneKind = "ios" | "android" | "none";

const IN_APP_BROWSER = /FBAN|FBAV|FB_IAB|Instagram|Snapchat|TikTok|MicroMessenger|Line\/|Twitter|LinkedInApp|GSA\//i;

/** iPhone or Android phone. Tablets and desktops are not phones for this feature. */
export function detectPhone(userAgent: string): PhoneKind {
  if (/iPhone|iPod/.test(userAgent)) return "ios";
  if (/Android/.test(userAgent) && /Mobile/.test(userAgent)) return "android";
  return "none";
}

export function isInAppBrowser(userAgent: string): boolean {
  if (IN_APP_BROWSER.test(userAgent)) return true;
  // Android web views mark themselves with "; wv)".
  return /Android/.test(userAgent) && /; wv\)/.test(userAgent);
}

export function installMode(input: {
  userAgent: string;
  standalone: boolean;
  installed: boolean;
  hasPrompt: boolean;
}): InstallMode {
  if (input.standalone || input.installed) return "hidden";
  const phone = detectPhone(input.userAgent);
  if (phone === "none") return "hidden";
  if (isInAppBrowser(input.userAgent)) return "unsupported";
  if (phone === "ios") return "ios-steps";
  return input.hasPrompt ? "prompt" : "android-steps";
}

/** What the back bar does: step back when the app has an earlier screen, else go to the home screen. */
export function backTarget(historyLength: number, pathname: string): "history" | string {
  return historyLength > 1 ? "history" : ownerHomeFor(pathname);
}

/** What happens after Android's own install prompt closes. A "no" shows nothing: the owner just said it. */
export function afterInstallPrompt(outcome: "accepted" | "dismissed"): "installed" | "nothing" {
  return outcome === "accepted" ? "installed" : "nothing";
}
