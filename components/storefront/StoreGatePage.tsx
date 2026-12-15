import React from "react";
import { Globe, Store } from "lucide-react";

export type StoreGateState =
  | "disabled"
  | "suspended_unpaid"
  | "paused_full"
  | "trashed";

export interface StoreGatePageProps {
  state?: StoreGateState;
  storeName?: string;
  publicNoticeCopy?: string | null;
  /** Site-mode websites get their own wording. */
  isWebsite?: boolean;
}

const GATE_COPY: Record<
  StoreGateState,
  {
    pill: string;
    heading: string;
    body: string;
  }
> = {
  disabled: {
    pill: "STORE UNAVAILABLE",
    heading: "This store is currently unavailable",
    body: "You can\u2019t shop here right now. Please check back later.",
  },
  suspended_unpaid: {
    // Intentionally identical to disabled: never expose unpaid status publicly
    pill: "STORE UNAVAILABLE",
    heading: "This store is currently unavailable",
    body: "You can\u2019t shop here right now. Please check back later.",
  },
  paused_full: {
    pill: "BACK SOON",
    heading: "This store is taking a short break",
    body: "We\u2019re making a few updates behind the scenes. Please check back soon.",
  },
  trashed: {
    pill: "STORE CLOSED",
    heading: "This store has closed",
    body: "This storefront is no longer open for orders.",
  },
};

const WEBSITE_GATE_COPY: typeof GATE_COPY = {
  disabled: {
    pill: "WEBSITE UNAVAILABLE",
    heading: "This website is currently unavailable",
    body: "This website can\u2019t be viewed right now. Please check back later.",
  },
  suspended_unpaid: {
    // Intentionally identical to disabled: never expose unpaid status publicly
    pill: "WEBSITE UNAVAILABLE",
    heading: "This website is currently unavailable",
    body: "This website can\u2019t be viewed right now. Please check back later.",
  },
  paused_full: {
    pill: "BACK SOON",
    heading: "This website is taking a short break",
    body: "We\u2019re making a few updates behind the scenes. Please check back soon.",
  },
  trashed: {
    pill: "WEBSITE CLOSED",
    heading: "This website has closed",
    body: "This website is no longer online.",
  },
};

export default function StoreGatePage({
  state = "disabled",
  publicNoticeCopy,
  isWebsite = false,
}: StoreGatePageProps) {
  const table = isWebsite ? WEBSITE_GATE_COPY : GATE_COPY;
  const copy = table[state] ?? table.disabled;
  const bodyText =
    state === "paused_full" && publicNoticeCopy?.trim()
      ? publicNoticeCopy.trim()
      : copy.body;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#1C1917] font-sans">
      {/* Top header bar */}
      <header className="w-full px-6 sm:px-10 pt-5 pb-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#E8E2D9]">
            <img
              src="/pimain2.png"
              alt="PixeoCommerce"
              className="h-6 w-6 rounded-md object-contain"
            />
            <span className="text-[15px] font-bold tracking-tight text-[#1C1917]">
              PixeoCommerce
            </span>
          </div>
        </div>
      </header>

      {/* Centered gate card */}
      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-[540px] rounded-[24px] bg-white border border-[#EDE7DE] shadow-[0_20px_50px_-15px_rgba(28,25,23,0.08)] px-7 py-10 sm:px-14 sm:py-12 text-center">
          {/* Soft peach circular icon */}
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-[#FADFD4]">
            {isWebsite ? (
              <Globe className="h-6 w-6 text-[#2C221E]" strokeWidth={1.75} />
            ) : (
              <Store className="h-6 w-6 text-[#2C221E]" strokeWidth={1.75} />
            )}
          </div>

          {/* Status pill */}
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-[#FBF0EA] px-3.5 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#A85A42]" />
            <span className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#6B3E2E]">
              {copy.pill}
            </span>
          </div>

          {/* Serif heading */}
          <h1
            className="text-[32px] sm:text-[38px] leading-[1.15] font-normal tracking-[-0.015em] text-[#1C1917] mb-5"
            style={{ fontFamily: 'Georgia, "Times New Roman", Times, serif' }}
          >
            {copy.heading}
          </h1>

          {/* Subtext */}
          <p className="text-[15px] leading-relaxed text-[#5C564E] max-w-md mx-auto">
            {bodyText}
          </p>

          {/* Divider */}
          <hr className="my-8 border-[#EAE4DB]" />

          {/* Store owner sign-in */}
          <div className="space-y-1">
            <p className="text-xs text-[#6E675F]">{isWebsite ? "Website owner?" : "Store owner?"}</p>
            <a
              href="https://dashboard.pixeocommerce.com/login"
              className="inline-block text-[13px] font-semibold text-[#1C1917] underline underline-offset-4 decoration-[#1C1917]/60 hover:decoration-[#1C1917] transition-colors"
            >
              Sign in to manage your {isWebsite ? "website" : "store"}
            </a>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="pb-8 pt-2 text-center">
        <div className="inline-flex items-center gap-2 text-xs text-[#6E675F]">
          <img
            src="/pimain2.png"
            alt="PixeoCommerce"
            className="h-4 w-4 rounded-sm object-contain"
          />
          <span>Powered by PixeoCommerce</span>
        </div>
      </footer>
    </div>
  );
}
