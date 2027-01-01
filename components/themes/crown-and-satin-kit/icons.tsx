import React from "react";

type LineProps = { d: string; className?: string; box?: number; stroke?: number; circle?: [number, number, number] };

const Line = ({ d, className, box = 24, stroke = 1.4, circle }: LineProps) => (
  <svg className={className} viewBox={`0 0 ${box} ${box}`} fill="none" stroke="currentColor" strokeWidth={stroke} overflow="visible" aria-hidden="true" focusable="false">
    {circle ? <circle cx={circle[0]} cy={circle[1]} r={circle[2]} /> : null}
    <path d={d} />
  </svg>
);

export const HEART =
  "M12 20.5l-1.35-1.23C5.4 14.6 2 11.55 2 7.8 2 4.95 4.25 2.7 7.1 2.7c1.62 0 3.18.75 4.2 1.95L12 5.45l.7-.8c1.02-1.2 2.58-1.95 4.2-1.95C19.75 2.7 22 4.95 22 7.8c0 3.75-3.4 6.8-8.65 11.47L12 20.5z";

export const SearchIcon = () => <Line circle={[9.6, 9.6, 7.6]} d="M15.2 15.2L22.3 22.3" />;
export const AccountIcon = () => <Line circle={[12, 7, 4.1]} d="M2.6 21.2c0-4.9 3.6-7.4 9.4-7.4s9.4 2.5 9.4 7.4z" />;
/** A bag with its handle folded in; the handle stands up once something is inside. */
export const BagIcon = ({ full }: { full?: boolean }) => (
  <Line
    d={`M3.2 2.9h17.6l.9 13.9c.2 2.8-1.6 4.7-4.3 4.7H6.6c-2.7 0-4.5-1.9-4.3-4.7z${full ? "M7.6 7.2V2.4c0-2.6 1.7-4.3 4.4-4.3s4.4 1.7 4.4 4.3v4.8" : "M7.6 2.9c0 3.1 1.7 5.1 4.4 5.1s4.4-2 4.4-5.1"}`}
  />
);
export const HeartIcon = ({ className, stroke }: { className?: string; stroke?: number }) => <Line className={className} stroke={stroke} d={HEART} />;
export const MenuIcon = () => <Line d="M3 6h18M3 12h18M3 18h18" />;
export const CloseIcon = ({ stroke }: { stroke?: number }) => <Line stroke={stroke} d="M5 5l14 14M19 5L5 19" />;
export const Chevron = ({ className }: { className?: string }) => <Line className={className} d="M6 9l6 6 6-6" />;
export const Prev = ({ stroke = 1.3 }: { stroke?: number }) => <Line box={12} stroke={stroke} d="M7.5 2L3.5 6l4 4" />;
export const Next = ({ stroke = 1.3 }: { stroke?: number }) => <Line box={12} stroke={stroke} d="M4.5 2l4 4-4 4" />;
export const Arrow = () => <Line d="M5 12h14M13 6l6 6-6 6" />;
export const Check = () => <Line box={20} d="M4 10.5l4 4 8-8.5" />;
export const Plus = () => <Line box={12} stroke={1} d="M6 2v8M2 6h8" />;
export const Minus = () => <Line box={12} stroke={1} d="M2 6h8" />;
export const Bin = () => <Line d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13" />;
export const Zoom = () => <Line circle={[10.5, 10.5, 7]} stroke={1.5} d="M15.6 15.6l5.4 5.4M10.5 7.8v5.4M7.8 10.5h5.4" />;

const filled = (viewBox: string, children: React.ReactNode, className?: string) => (
  <svg className={className} viewBox={viewBox} fill="currentColor" aria-hidden="true" focusable="false">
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
  if (name === "sparkle") return <Line stroke={1} d="M12 3l2.2 6.3L20.5 11.5l-6.3 2.2L12 20l-2.2-6.3L3.5 11.5l6.3-2.2L12 3z" />;
  if (name === "shield") return <Line stroke={1} d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3zM9 12l2 2 4-4" />;
  return <Line stroke={1} d={HEART} />;
}

const STRIP_HEART =
  "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";

/** The small mark between the words of a moving strip. */
export function StripIcon({ name }: { name: string }) {
  if (name === "heart") return filled("0 0 24 24", <path d={STRIP_HEART} />, "is-heart");
  if (name === "star") return filled("0 0 24 24", <path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z" />, "is-star");
  if (name === "diamond") return filled("0 0 16 16", <path d="M8 1l7 7-7 7-7-7 7-7z" />, "is-diamond");
  return null;
}
