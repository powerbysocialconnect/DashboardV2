"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { useUIStrings } from "@/components/themes/shared/ThemeFrame";

const button =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--pc-border)] px-4 text-sm font-medium transition-colors hover:border-[var(--pc-text)]";

/** Plain share links: no tracking scripts. `url` is the full public address of the post. */
export default function ShareRow({ url, title }: { url: string; title: string }) {
  const ui = useUIStrings();
  const [copied, setCopied] = useState(false);
  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);
  const links = [
    { label: "WhatsApp", href: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}` },
    { label: "X", href: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}` },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked: the other links still work.
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={ui.shareThis} role="group">
      <button type="button" onClick={copy} className={button} aria-live="polite">
        {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Link2 aria-hidden="true" className="h-4 w-4" />}
        {copied ? ui.linkCopied : ui.copyLink}
      </button>
      {links.map((l) => (
        <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={button}>
          {l.label}
        </a>
      ))}
    </div>
  );
}
