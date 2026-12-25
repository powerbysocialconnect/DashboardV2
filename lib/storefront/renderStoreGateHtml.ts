import type { StoreGateState } from "@/components/storefront/StoreGatePage";

const GATE_COPY: Record<
  StoreGateState,
  {
    title: string;
    pill: string;
    heading: string;
    body: string;
  }
> = {
  disabled: {
    title: "Store Unavailable | PixeoCommerce",
    pill: "STORE UNAVAILABLE",
    heading: "This store is currently unavailable",
    body: "You can\u2019t shop here right now. Please check back later.",
  },
  suspended_unpaid: {
    // Intentionally identical to disabled: never expose unpaid status publicly
    title: "Store Unavailable | PixeoCommerce",
    pill: "STORE UNAVAILABLE",
    heading: "This store is currently unavailable",
    body: "You can\u2019t shop here right now. Please check back later.",
  },
  paused_full: {
    title: "Back Soon | PixeoCommerce",
    pill: "BACK SOON",
    heading: "This store is taking a short break",
    body: "We\u2019re making a few updates behind the scenes. Please check back soon.",
  },
  trashed: {
    title: "Store Closed | PixeoCommerce",
    pill: "STORE CLOSED",
    heading: "This store has closed",
    body: "This storefront is no longer open for orders.",
  },
};

/** Website (site-mode) copy: visitors, not shoppers; no orders. */
const WEBSITE_GATE_COPY: typeof GATE_COPY = {
  disabled: {
    title: "Website Unavailable | PixeoCommerce",
    pill: "WEBSITE UNAVAILABLE",
    heading: "This website is currently unavailable",
    body: "This website can\u2019t be viewed right now. Please check back later.",
  },
  suspended_unpaid: {
    // Intentionally identical to disabled: never expose unpaid status publicly
    title: "Website Unavailable | PixeoCommerce",
    pill: "WEBSITE UNAVAILABLE",
    heading: "This website is currently unavailable",
    body: "This website can\u2019t be viewed right now. Please check back later.",
  },
  paused_full: {
    title: "Back Soon | PixeoCommerce",
    pill: "BACK SOON",
    heading: "This website is taking a short break",
    body: "We\u2019re making a few updates behind the scenes. Please check back soon.",
  },
  trashed: {
    title: "Website Closed | PixeoCommerce",
    pill: "WEBSITE CLOSED",
    heading: "This website has closed",
    body: "This website is no longer online.",
  },
};

// Lucide "globe" for websites, Lucide "store" for shops.
const GLOBE_ICON_PATHS = `          <circle cx="12" cy="12" r="10"></circle>
          <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path>
          <path d="M2 12h20"></path>`;
const SHOP_ICON_PATHS = `          <path d="M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5"></path>
          <path d="M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244"></path>
          <path d="M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05"></path>`;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderStoreGateHtml(opts: {
  state?: StoreGateState;
  publicNoticeCopy?: string | null;
  isWebsite?: boolean;
  iconLinksHtml?: string;
}): string {
  const state: StoreGateState =
    opts.state && opts.state in GATE_COPY ? opts.state : "disabled";
  const copy = (opts.isWebsite ? WEBSITE_GATE_COPY : GATE_COPY)[state];
  const site = opts.isWebsite ? "website" : "store";
  const rawBody =
    state === "paused_full" && opts.publicNoticeCopy?.trim()
      ? opts.publicNoticeCopy.trim()
      : copy.body;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(copy.title)}</title>${opts.iconLinksHtml ? `\n  ${opts.iconLinksHtml}` : ""}
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      background-color: #FAF7F2;
      color: #1C1917;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    header {
      width: 100%;
      padding: 20px 24px 16px;
    }
    .header-inner {
      max-width: 1280px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      gap: 10px;
      padding-bottom: 16px;
      border-bottom: 1px solid #E8E2D9;
    }
    .logo-sm {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      object-fit: contain;
    }
    .brand {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: #1C1917;
    }
    main {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 40px 20px;
    }
    .card {
      width: 100%;
      max-width: 540px;
      border-radius: 24px;
      background: #FFFFFF;
      border: 1px solid #EDE7DE;
      box-shadow: 0 20px 50px -15px rgba(28, 25, 23, 0.08);
      padding: 40px 28px;
      text-align: center;
    }
    @media (min-width: 640px) {
      header { padding: 20px 40px 16px; }
      .card { padding: 48px 56px; }
    }
    .icon-wrap {
      margin: 0 auto 24px;
      width: 56px;
      height: 56px;
      border-radius: 9999px;
      background: #FADFD4;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 24px;
      padding: 6px 14px;
      border-radius: 9999px;
      background: #FBF0EA;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #6B3E2E;
    }
    .pill-dot {
      width: 6px;
      height: 6px;
      border-radius: 9999px;
      background: #A85A42;
    }
    h1 {
      font-family: Georgia, "Times New Roman", Times, serif;
      font-size: 32px;
      line-height: 1.15;
      font-weight: 400;
      letter-spacing: -0.015em;
      color: #1C1917;
      margin-bottom: 20px;
    }
    @media (min-width: 640px) {
      h1 { font-size: 38px; }
    }
    .subtext {
      font-size: 15px;
      line-height: 1.625;
      color: #5C564E;
      max-width: 28rem;
      margin: 0 auto;
    }
    hr {
      margin: 32px 0;
      border: 0;
      border-top: 1px solid #EAE4DB;
    }
    .owner-label {
      font-size: 12px;
      color: #6E675F;
      margin-bottom: 4px;
    }
    .owner-link {
      display: inline-block;
      font-size: 13px;
      font-weight: 600;
      color: #1C1917;
      text-decoration: underline;
      text-underline-offset: 4px;
      text-decoration-color: rgba(28, 25, 23, 0.6);
    }
    footer {
      padding: 8px 0 32px;
      text-align: center;
    }
    .footer-inner {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: #6E675F;
    }
    .logo-xs {
      width: 16px;
      height: 16px;
      border-radius: 3px;
      object-fit: contain;
    }
  </style>
</head>
<body>
  <header>
    <div class="header-inner">
      <img src="/pimain2.png" alt="PixeoCommerce" class="logo-sm" />
      <span class="brand">PixeoCommerce</span>
    </div>
  </header>
  <main>
    <div class="card">
      <div class="icon-wrap">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2C221E" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
${opts.isWebsite ? GLOBE_ICON_PATHS : SHOP_ICON_PATHS}
        </svg>
      </div>
      <div class="pill">
        <span class="pill-dot"></span>
        <span>${escapeHtml(copy.pill)}</span>
      </div>
      <h1>${escapeHtml(copy.heading)}</h1>
      <p class="subtext">${escapeHtml(rawBody)}</p>
      <hr />
      <div>
        <p class="owner-label">${opts.isWebsite ? "Website owner?" : "Store owner?"}</p>
        <a href="https://dashboard.pixeocommerce.com/login" class="owner-link">Sign in to manage your ${site}</a>
      </div>
    </div>
  </main>
  <footer>
    <div class="footer-inner">
      <img src="/pimain2.png" alt="PixeoCommerce" class="logo-xs" />
      <span>Powered by PixeoCommerce</span>
    </div>
  </footer>
</body>
</html>`;
}
