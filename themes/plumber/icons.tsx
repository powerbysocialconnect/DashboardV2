import React from "react";

/*
 * Plumbing service icons from UIX Icons (MIT licence,
 * https://github.com/mdrakibshekh/uix-icons). One stroke family so the
 * four service badges read as a matching set on the yellow circles.
 */

type IconProps = {
  size?: number | string;
  className?: string;
  style?: React.CSSProperties;
  strokeWidth?: number;
  "aria-hidden"?: boolean;
};

function makeIcon(paths: string[]) {
  function PlumberIcon({ size = 24, className, style, strokeWidth = 1.75 }: IconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={size}
        height={size}
        className={className}
        style={style}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        {paths.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </svg>
    );
  }
  return PlumberIcon;
}

/** Dripping tap and pipe: everyday repairs. */
export const TapRepairIcon = makeIcon([
  "M5 7.5h3a2.5 2.5 0 0 1 2.5 2.5A2.5 2.5 0 0 1 8 12.5H5A2.5 2.5 0 0 1 2.5 10A2.5 2.5 0 0 1 5 7.5m5.5 2.5h5a3.5 3.5 0 0 1 3.5 3.5V15m-2 0h4M6.5 3.5v4m-3-4h6M19 17.75c-1 1.25-1.75 2-1.75 2.25a1.75 1.75 0 0 0 3.5 0c0-.25-.75-1-1.75-2.25",
]);

/** Wall boiler with flame: heating. */
export const BoilerIcon = makeIcon([
  "M8.5 2.5h7A3.5 3.5 0 0 1 19 6v8a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 14V6a3.5 3.5 0 0 1 3.5-3.5m.5 3h6",
  "M12 15c-1.75 0-2.75-1.25-2.75-2.75C9.25 10.5 10.75 9.5 11 8c1 .75 1.5 1.5 1.5 2.5c.5-.5.75-1 1-1.75c.75 1 1.25 2.25 1.25 3.5c0 1.5-1 2.75-2.75 2.75m-3 2.5v4m6-4v4",
]);

/** Bath with tap: bathrooms. */
export const BathIcon = makeIcon([
  "M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5Zm2.5 0V6a2.5 2.5 0 0 1 5 0M7 19.5V21m10-1.5V21",
]);

/** Burst pipe: emergencies. */
export const BurstPipeIcon = makeIcon([
  "M2.5 12.5h7l1.25 2l-1.25 2l1.25 2H2.5m19-6h-8l1.25 2l-1.25 2l1.25 2h6.75m-9.5-9v-6m-3.5 6L6.5 5m9 4.5l2-4.5",
]);
