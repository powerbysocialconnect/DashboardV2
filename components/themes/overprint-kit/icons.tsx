import React from "react";

const PATHS = {
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  bag: <path d="M4.5 8.5h15l1.1 12H3.4zM8.2 9V6.6a3.8 3.8 0 0 1 7.6 0V9" />,
  account: <><circle cx="12" cy="8.5" r="3.75" /><path d="M4.5 19.75c1.15-3.4 3.95-5.25 7.5-5.25s6.35 1.85 7.5 5.25" /></>,
  heart: <path className="op-heart-fill" d="M12 20.2 4.2 12.5A4.6 4.6 0 0 1 12 7.6a4.6 4.6 0 0 1 7.8 4.9Z" />,
  right: <path d="M3 12h17m-6-6 6 6-6 6" />,
  left: <path d="M21 12H4m6 6-6-6 6-6" />,
  "up-right": <path d="M5 19 19 5M7 5h12v12" />,
  up: <path d="m5 15 7-7 7 7" />,
  down: <path d="m5 9 7 7 7-7" />,
  close: <path d="m5 5 14 14M19 5 5 19" />,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 4.5 4.5" /></>,
  plus: <path d="M4 12h16M12 4v16" />,
  minus: <path d="M4 12h16" />,
  tick: <path d="m4 12 5 5L20 6" />,
  ruler: <path d="m3 16 13-13 5 5L8 21zM12 7l3 3m-7 1 2 2m-6 2 3 3" />,
  fabric: <path d="M3 5h18v14H3zM7 5v14m5-14v14m5-14v14M3 10h18M3 14h18" />,
  registration: <><circle cx="12" cy="12" r="7" /><path d="M12 2v20M2 12h20" /></>,
  truck: <><path d="M2 5h12v12H2zM14 9h4l4 4v4h-8" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>,
  instagram: <><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><circle cx="12" cy="12" r="3.5" /><path d="M17 7h.1" /></>,
  video: <><rect x="2.5" y="5.5" width="19" height="13" rx="3" /><path d="m10 9 5 3-5 3Z" /></>,
};

export type IconName = keyof typeof PATHS;

/** The theme's own line icons, so nothing falls back to a stock icon set. */
export default function Icon({ name, className = "", stroke = 1.55 }: { name: IconName; className?: string; stroke?: number }) {
  return (
    <svg className={`op-icon${className ? ` ${className}` : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
