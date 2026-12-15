import Link from "next/link";
import { ImageIcon, ExternalLink } from "lucide-react";

/**
 * Read-only view of the store logo inside the theme editor. The logo is changed in
 * one place only: Settings, Brand and logo.
 */
/** "Website logo" on a website (no-product plan or website-only theme), "Store logo" on a shop. */
export function logoLabel(isWebsite: boolean): string {
  return isWebsite ? "Website logo" : "Store logo";
}

export function StoreLogoLink({
  logoUrl,
  isWebsite = false,
  className = "",
}: {
  logoUrl: string;
  isWebsite?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-3 ${className}`} data-testid="editor-logo-link">
      <div className="flex h-12 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/30 p-1">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt={isWebsite ? "Your website logo" : "Your store logo"} className="max-h-full max-w-full object-contain" />
        ) : (
          <ImageIcon className="h-5 w-5 text-muted-foreground/60" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 text-xs text-muted-foreground">
        <p>{logoUrl ? "Your logo is set in Brand and logo." : "No logo yet. Add one in Brand and logo."}</p>
        <Link
          href="/dashboard/settings/brand"
          className="mt-0.5 inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4"
        >
          Change logo
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
