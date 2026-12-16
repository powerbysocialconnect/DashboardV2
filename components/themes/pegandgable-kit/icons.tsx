import React from "react";

/** Instagram and Facebook marks from the design's asset pack (Lucide outlines; not in our lucide-react build). */
export function SocialIcon({ platform, label }: { platform: string; label: string }) {
  const paths =
    platform === "instagram" ? (
      <>
        <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8A4 4 0 0 1 16 11.37m1.5-4.87h.01" />
      </>
    ) : platform === "facebook" ? (
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    ) : null;
  // Other accounts (TikTok, X, YouTube) have no mark in the design: show their name.
  if (!paths) return <span className="pg-social-word">{label}</span>;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths}
    </svg>
  );
}
