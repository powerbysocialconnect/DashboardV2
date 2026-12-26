import React from "react";

/** Lacelle's own fine-line icon set, drawn to match the approved design. */
function icon(children: React.ReactNode, defaultSize = 22) {
  return function LacelleIcon({ size = defaultSize, className }: { size?: number; className?: string }) {
    return (
      <svg
        className={className ? `lc-ic ${className}` : "lc-ic"}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.55}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        {children}
      </svg>
    );
  };
}

export const SearchIcon = icon(
  <>
    <circle cx="10.5" cy="10.5" r="5.5" />
    <path d="m15 15 5 5" />
  </>
);
export const UserIcon = icon(
  <>
    <circle cx="12" cy="7" r="3.3" />
    <path d="M5 21v-2a7 7 0 0 1 14 0v2z" />
  </>
);
export const BagIcon = icon(<path d="M5 7h14l1 14H4L5 7z M9 8V6a3 3 0 0 1 6 0v2" />);
export const MenuIcon = icon(<path d="M4 7h16M4 12h16M4 17h12" />);
export const CloseIcon = icon(<path d="m6 6 12 12M18 6 6 18" />);
export const ChevronIcon = icon(<path d="m6 9 6 6 6-6" />, 19);
export const ArrowIcon = icon(<path d="M4 12h15m-6-5 5 5-5 5" />);
export const CheckIcon = icon(<path d="m5 12 4 4L19 6" />);
export const MinusIcon = icon(<path d="M6 12h12" />, 21);
export const PlusIcon = icon(<path d="M6 12h12m-6-6v12" />, 21);
export const InstagramIcon = icon(
  <>
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.4" cy="6.7" r=".8" />
  </>
);
export const YoutubeIcon = icon(
  <>
    <rect x="3" y="5" width="18" height="14" rx="4" />
    <path d="m10 9 5 3-5 3z" />
  </>
);
