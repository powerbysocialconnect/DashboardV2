/** Line icons used across the seller dashboard, drawn to match the 05 mockups. */
export const STALL_DASH_ICONS = {
  overview: "M3 11l9-7 9 7v9H3zm7 9v-6h4v6",
  items: "M4 6h16v14H4zM9 6V4h6v2m-6 5h6",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zm3 5h6m-6 4h6",
  messages: "M4 5h16v11H10l-5 4v-4H4zm4 4h8m-8 3h5",
  payouts: "M4 7h16v13H4zm0 0 12-3v3m4 5h-5v3h5",
  theme: "M3 4h18v16H3zm0 5h18M10 9v11",
  share: "M8 8l4-4 4 4m-4-4v11m-7-3v8h14v-8",
  settings: "M4 7h16M4 17h16m-11-3v6m6-16v6",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M6 6l12 12M18 6 6 18",
  external: "M13 4h7v7m0-7-9 9m8 0v6H5V5h7",
  back: "M11 5l-7 7 7 7m-7-7h16",
  plus: "M12 5v14M5 12h14",
  trash: "M4 7h16m-11 0V4h6v3M6 7l1 13h10l1-13m-8 4v5m4-5v5",
  lock: "M7 10V7a5 5 0 0 1 10 0v3m-12 0h14v11H5zm7 4v3",
  camera: "M4 8h4l1.5-3h5L16 8h4v11H4zm8 2a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 1 0 0-6.4",
  check: "M5 12.5l4.5 4.5L19 7.5",
  copy: "M9 9h11v11H9zM15 9V4H4v11h5",
  logout: "M10 4H5v16h5m4-4 4-4-4-4m4 4H9",
  grip: "M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1",
  more: "M5 12h.1M12 12h.1M19 12h.1",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z",
  plan: "M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4 6.7 19.1l1-5.8-4.2-4.1 5.9-.9z",
  team: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.4c2.2.7 3.5 2.6 3.5 5.6",
} as const;

export type StallDashIconName = keyof typeof STALL_DASH_ICONS;

export function DashIcon({ name }: { name: StallDashIconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={STALL_DASH_ICONS[name]}
        fill="none"
        stroke="currentColor"
        strokeWidth={name === "grip" || name === "more" ? 3.2 : 1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
