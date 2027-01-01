import React from "react";

const Line = ({ d, className }: { d: string; className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true" focusable="false">
    <path d={d} />
  </svg>
);

export const HEART = "M12 20 4.8 12.9a4.6 4.6 0 0 1 6.5-6.5l.7.7.7-.7a4.6 4.6 0 0 1 6.5 6.5Z";

export const SearchIcon = () => <Line d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.6-1.9 5 5" />;
export const AccountIcon = () => <Line d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.500 8.500c0-4 3.400-6 7.500-6s7.500 2 7.500 6" />;
export const BagIcon = () => <Line d="M5 8h14l-.8 12.500H5.8ZM8.500 10V7a3.500 3.500 0 0 1 7 0v3" />;
export const HeartIcon = ({ className }: { className?: string }) => <Line className={className} d={HEART} />;
export const MenuIcon = () => <Line d="M3 7h18M3 12h18M3 17h18" />;
export const CloseIcon = () => <Line d="M5 5l14 14M19 5 5 19" />;
export const Chevron = ({ className }: { className?: string }) => <Line className={className} d="m6 9 6 6 6-6" />;
export const Prev = () => <Line d="m15 5-7 7 7 7" />;
export const Next = () => <Line d="m9 5 7 7-7 7" />;
export const Arrow = () => <Line d="M4 12h16m-6-6 6 6-6 6" />;
export const Check = () => <Line d="m4 12.500 5 5L20 6.500" />;
export const Plus = () => <Line d="M12 5v14M5 12h14" />;
export const Minus = () => <Line d="M5 12h14" />;
export const Bin = () => <Line d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13" />;
export const Zoom = () => <Line d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.6-1.9 5 5M10.500 8v5M8 10.500h5" />;

const filled = (viewBox: string, children: React.ReactNode) => (
  <svg viewBox={viewBox} fill="currentColor" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

const STAR = [
  "M15.0 27.5L18.6 38.0L29.7 38.2L20.9 44.9L24.1 55.5L15.0 49.2L5.9 55.5L9.1 44.9L0.3 38.2L11.4 38.0z",
  "M58.5 0.5L65.6 20.8L87.0 21.2L69.9 34.2L76.1 54.8L58.5 42.5L40.9 54.8L47.1 34.2L30.0 21.2L51.4 20.8z",
  "M102.0 27.5L105.6 38.0L116.7 38.2L107.9 44.9L111.1 55.5L102.0 49.2L92.9 55.5L96.1 44.9L87.3 38.2L98.4 38.0z",
];

/** The large icons of the three-column block and the product highlights. */
export function FeatureIcon({ name }: { name: string }) {
  if (name === "bubbles")
    return filled("0 0 117 74", (
      <>
        <path d="M12 0h54c6.6 0 12 5.4 12 12v6H60c-6.6 0-12 5.4-12 12v20H38L22 66V50H12C5.4 50 0 44.6 0 38V12C0 5.4 5.4 0 12 0z" />
        <path d="M62 22h45c5.5 0 10 4.5 10 10v22c0 5.5-4.5 10-10 10h-13v11L82 64H62c-5.5 0-10-4.5-10-10V32c0-5.5 4.5-10 10-10z" />
      </>
    ));
  if (name === "stars") return filled("0 0 117 58", STAR.map((d) => <path key={d} d={d} />));
  if (name === "crown")
    return filled("0 0 117 62", (
      <>
        <path d="M18 47L6.5 24.5c9 8.5 17.5 9 23.5-9.5 5 17.5 18 18 28.5-7 10.5 25 23.5 24.5 28.5 7 6 18.5 14.5 18 23.5 9.5L99 47c-24-5-57-5-81 0z" />
        <path d="M19 51.5c24-5 55-5 79 0-2 5.5-4 7-7 7.7-20 3.7-45 3.7-65 0-3-.7-5-2.2-7-7.7z" />
        <circle cx="4" cy="22" r="3.6" />
        <circle cx="30" cy="10" r="4" />
        <circle cx="58.5" cy="4.5" r="4.5" />
        <circle cx="87" cy="10" r="4" />
        <circle cx="113" cy="22" r="3.6" />
      </>
    ));
  if (name === "sparkle") return <Line d="M12 3c1 5.500 3.500 8 9 9-5.500 1-8 3.500-9 9-1-5.500-3.500-8-9-9 5.500-1 8-3.500 9-9Z" />;
  if (name === "shield") return <Line d="M12 3 4.500 6v5.500c0 4.500 3 8 7.500 9.500 4.500-1.500 7.500-5 7.500-9.500V6Zm-3.500 9 2.500 2.500 4.500-4.500" />;
  return <Line d={HEART} />;
}

/** The small mark between the words of a moving strip. */
export function StripIcon({ name }: { name: string }) {
  if (name === "heart") return filled("0 0 24 24", <path d={HEART} />);
  if (name === "star") return filled("0 0 24 24", <path d="m12 2 2.900 6.600 7.100.7-5.400 4.800 1.600 7.100L12 17.500l-6.200 3.700 1.600-7.100L2 9.300l7.100-.7Z" />);
  if (name === "diamond") return filled("0 0 24 24", <path d="m12 2 8 10-8 10-8-10Z" />);
  return null;
}
