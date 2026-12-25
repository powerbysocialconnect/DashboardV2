import type { NextRequest } from "next/server";
import { getStorefrontRequest, getPasswordPageStore } from "@/lib/storefront/storefrontRequest";
import { sanitizeReturnTo } from "@/lib/storefront/unlockHandler";
import { isSafeRelativePath } from "@/lib/safeAssetUrl";
import { getStoreBrowserIcons, renderBrowserIconLinksHtml } from "@/lib/storefront/browserIcons";

const responseHeaders = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store, private",
  "X-Robots-Tag": "noindex, nofollow",
  "Retry-After": "3600",
  Vary: "Cookie",
};

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const access = await getStorefrontRequest(subdomain);
  if (!access || access.state !== "password_locked") {
    return new Response(null, { status: 404, headers: responseHeaders });
  }

  const store = getPasswordPageStore(access.store);
  const iconLinksHtml = renderBrowserIconLinksHtml(await getStoreBrowserIcons(access.store));
  const returnTo = sanitizeReturnTo(request.headers.get("x-store-pathname"), request.url);
  const rawError = request.headers.get("x-store-unlock-error");
  const error = rawError === "incorrect" ? "Incorrect password. Please try again."
    : rawError === "rate_limited" ? "Too many attempts. Please wait and try again." : "";
  const accent = /^#[\da-f]{6}$/i.test(store.accentColor ?? "") ? store.accentColor : "#18181B";
  const logo = store.logoUrl && (isSafeRelativePath(store.logoUrl) || /^https:\/\//.test(store.logoUrl))
    ? `<img src="${escapeHtml(store.logoUrl)}" alt="${escapeHtml(store.name)}">`
    : `<p><strong>${escapeHtml(store.name)}</strong></p>`;

  // Next.js page rewrites discard the proxy status. The route handler sends a
  // complete password form with an actual 503, before any storefront page runs.
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>Password-protected store</title>
  ${iconLinksHtml}
  <link rel="stylesheet" href="/storefront-holding.css">
</head>
<body>
  <div style="--gate-accent:${accent}">
    <main>
      <section>
        ${logo}
        <div aria-hidden="true"></div>
        <h1>${escapeHtml(store.headline?.trim() || "Private drop")}</h1>
        <p>${escapeHtml(store.message?.trim() || "Enter the store password to come in.")}</p>
        <form method="post" action="/api/storefront/unlock">
          <input type="hidden" name="subdomain" value="${escapeHtml(store.subdomain)}">
          <input type="hidden" name="returnTo" value="${escapeHtml(returnTo)}">
          <label for="storefront-password">Store password</label>
          <input id="storefront-password" name="password" type="password" autocomplete="current-password" required autofocus${error ? ' aria-invalid="true" aria-describedby="storefront-password-error"' : ""}>
          ${error ? `<p id="storefront-password-error" role="alert">${error}</p>` : ""}
          <button type="submit">Enter store</button>
        </form>
      </section>
    </main>
    <footer>
      <nav aria-label="Store information">
        <a href="https://dashboard.pixeocommerce.com/login">Store owner? Log in</a>
        <a href="https://pixeocommerce.com/privacy">Privacy</a>
        <a href="https://pixeocommerce.com/terms">Terms</a>
      </nav>
      <span>Powered by PixeoCommerce</span>
    </footer>
  </div>
</body>
</html>`;

  return new Response(html, { status: 503, headers: responseHeaders });
}
