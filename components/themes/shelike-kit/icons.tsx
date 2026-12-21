import React from "react";

const PATHS = {
  search: "M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  heart: "M20.8 8a4.5 4.5 0 0 0-8-2.9l-.8.9-.8-.9A4.5 4.5 0 0 0 4.4 11l7.6 8 7.6-8a4.5 4.5 0 0 0 1.2-3Z",
  user: "M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  bag: "M5 7h14l1 14H4L5 7ZM9 9V6a3 3 0 0 1 6 0v3",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "m6 6 12 12M18 6 6 18",
  down: "m6 9 6 6 6-6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  truck: "M3 5h12v12H3zM15 9h4l3 4v4h-7M8 19a2 2 0 1 0-4 0 2 2 0 0 0 4 0Zm12 0a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z",
  check: "m4 12 5 5L20 6",
  star: "m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z",
  arrow: "M3 12h17m-6-6 6 6-6 6",
  arrowl: "M21 12H4m6-6-6 6 6 6",
  zoom: "M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM11 8v6M8 11h6",
} as const;

export type IconName = keyof typeof PATHS;

/** The theme's line icons, drawn with currentColor. */
export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg className={`ico ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
