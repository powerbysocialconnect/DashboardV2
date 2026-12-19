import type { CSSProperties, ReactNode } from "react";
import StorefrontPasswordField from "./StorefrontPasswordField";
import { siteWords } from "@/lib/dashboard/siteWords";

interface StorefrontPasswordPageProps {
  store: {
    name: string;
    logoUrl: string | null;
    headline?: string;
    message?: string;
    subdomain: string;
    accentColor?: string;
  };
  returnTo: string;
  error?: "incorrect" | "rate_limited";
  /** A website (site mode) says "website", never "store". */
  isWebsite?: boolean;
}

const gateTheme = {
  "--gate-background": "#FAF7F2",
  "--gate-paper": "#FFFDFA",
  "--gate-border": "#E9DFD4",
  "--gate-input-border": "#918477",
  "--gate-ink": "#18181B",
  "--gate-muted": "#6F665D",
  "--gate-error": "#9A3D2A",
  "--gate-heading": 'Georgia, "Times New Roman", serif',
} as CSSProperties;

const footerLink = "rounded-sm underline decoration-current/50 underline-offset-4 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4";

export function StorefrontHoldingPage({
  name,
  logoUrl,
  headline,
  message,
  accentColor,
  children,
  isWebsite = false,
}: {
  name?: string;
  logoUrl?: string | null;
  headline: string;
  message?: string;
  accentColor?: string;
  children?: ReactNode;
  isWebsite?: boolean;
}) {
  const w = siteWords(isWebsite);
  const accent = accentColor && /^#[0-9a-f]{6}$/i.test(accentColor) ? accentColor : "var(--gate-ink)";

  return (
    <div
      style={{ ...gateTheme, "--gate-accent": accent } as CSSProperties}
      className="flex min-h-dvh flex-col bg-[var(--gate-background)] px-5 text-[var(--gate-ink)] sm:px-8"
    >
      <main className="grid flex-1 place-items-center py-10 sm:py-16">
        <section className="w-full min-w-0 max-w-md rounded-2xl border border-[var(--gate-border)] bg-[var(--gate-paper)] px-6 py-8 sm:px-10 sm:py-11">
          {logoUrl ? (
            <img src={logoUrl} alt={name || `${w.Site} logo`} className="mb-6 h-12 w-auto max-w-full object-contain object-left" />
          ) : name && (
            <p className="mb-6 break-words text-sm font-semibold">{name}</p>
          )}
          <div aria-hidden="true" className="mb-5 h-0.5 w-8 bg-[var(--gate-accent)]" />
          <h1 className="min-w-0 break-words text-balance text-4xl leading-tight tracking-tight [font-family:var(--gate-heading)] sm:text-5xl">{headline}</h1>
          {message && <p className="mt-4 whitespace-pre-line break-words text-base leading-relaxed text-[var(--gate-muted)]">{message}</p>}
          {children}
        </section>
      </main>
      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-[var(--gate-border)] py-6 text-sm text-[var(--gate-muted)]">
        <nav aria-label={`${w.Site} information`} className="flex flex-wrap gap-x-5 gap-y-3">
          <a className={footerLink} href="https://dashboard.pixeocommerce.com/login">{w.Site} owner? Log in</a>
          <a className={footerLink} href="https://pixeocommerce.com/privacy">Privacy</a>
          <a className={footerLink} href="https://pixeocommerce.com/terms">Terms</a>
        </nav>
        <div className="flex items-center gap-2">
          <img src="https://pixeocommerce.com/PixeoLogo.png" alt="" width={20} height={20} className="size-5 object-contain" />
          <span>Powered by PixeoCommerce</span>
        </div>
      </footer>
    </div>
  );
}

export default function StorefrontPasswordPage({ store, returnTo, error, isWebsite = false }: StorefrontPasswordPageProps) {
  const w = siteWords(isWebsite);
  const errorMessage = error === "rate_limited"
    ? "Too many attempts. Please wait and try again."
    : "Incorrect password. Please try again.";

  return (
    <StorefrontHoldingPage
      name={store.name}
      logoUrl={store.logoUrl}
      headline={store.headline?.trim() || "Private drop"}
      message={store.message?.trim() || `Enter the ${w.site} password to come in.`}
      accentColor={store.accentColor}
      isWebsite={isWebsite}
    >
      <form method="post" action="/api/storefront/unlock" className="mt-7 space-y-4">
        <input type="hidden" name="subdomain" value={store.subdomain} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <StorefrontPasswordField invalid={Boolean(error)} label={`${w.Site} password`} />
        {error && (
          <p id="storefront-password-error" role="alert" className="text-sm text-[var(--gate-error)]">
            {errorMessage}
          </p>
        )}
        <button type="submit" className="min-h-12 w-full rounded-lg bg-[var(--gate-ink)] px-4 py-2 text-sm font-semibold text-[var(--gate-paper)] hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gate-ink)]">
          Enter {w.site}
        </button>
      </form>
    </StorefrontHoldingPage>
  );
}
