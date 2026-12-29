import React from "react";

export type ZureaIconName =
  | "account"
  | "bag"
  | "cart"
  | "close"
  | "down"
  | "left"
  | "menu"
  | "minus"
  | "plus"
  | "right"
  | "search"
  | "trash"
  | "up"
  | "heart"
  | "heart-filled"
  | "truck"
  | "instagram"
  | "pinterest";

export function Icon({
  name,
  className,
  size = 18,
}: {
  name: ZureaIconName;
  className?: string;
  size?: number;
}) {
  const common = {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.45,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "account":
      return (
        <svg {...common}>
          <circle cx="12" cy="7.5" r="3" />
          <path d="M5 20c.6-4 3-6 7-6s6.4 2 7 6" />
        </svg>
      );
    case "bag":
      return (
        <svg {...common}>
          <path d="M5 8h14l1 13H4zM9 9V6a3 3 0 0 1 6 0v3" />
        </svg>
      );
    case "cart":
      return (
        <svg {...common}>
          <path d="M2 4h3l2.5 11h11l2-8H6" />
          <circle cx="9" cy="19" r="1" />
          <circle cx="18" cy="19" r="1" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      );
    case "down":
      return (
        <svg {...common}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
    case "left":
      return (
        <svg {...common}>
          <path d="m14 6-6 6 6 6" />
        </svg>
      );
    case "menu":
      return (
        <svg {...common}>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      );
    case "minus":
      return (
        <svg {...common}>
          <path d="M5 12h14" />
        </svg>
      );
    case "plus":
      return (
        <svg {...common}>
          <path d="M5 12h14m-7-7v14" />
        </svg>
      );
    case "right":
      return (
        <svg {...common}>
          <path d="m10 6 6 6-6 6" />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="10.5" cy="10.5" r="6" />
          <path d="m15 15 4 4" />
        </svg>
      );
    case "trash":
      return (
        <svg {...common}>
          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13m-8 3v7m4-7v7" />
        </svg>
      );
    case "up":
      return (
        <svg {...common}>
          <path d="m6 15 6-6 6 6" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common}>
          <path d="M12 20.3s-7-4.6-9-8.8C1.6 8.6 3.5 5 7 5c2.1 0 3.7 1.1 5 2.7C13.3 6.1 14.9 5 17 5c3.5 0 5.4 3.6 4 6.5-2 4.2-9 8.8-9 8.8z" />
        </svg>
      );
    case "heart-filled":
      return (
        <svg {...common} fill="currentColor">
          <path d="M12 20.3s-7-4.6-9-8.8C1.6 8.6 3.5 5 7 5c2.1 0 3.7 1.1 5 2.7C13.3 6.1 14.9 5 17 5c3.5 0 5.4 3.6 4 6.5-2 4.2-9 8.8-9 8.8z" />
        </svg>
      );
    case "truck":
      return (
        <svg {...common}>
          <path d="M2 6h12v10H2zM14 9h4l3 3v4h-7z" />
          <circle cx="6.5" cy="17.5" r="1.5" />
          <circle cx="17.5" cy="17.5" r="1.5" />
        </svg>
      );
    case "instagram":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="4" />
          <circle cx="12" cy="12" r="4" />
          <path d="M17 7h1" />
        </svg>
      );
    case "pinterest":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="m9 20 3-10m-1 5c1 2 5 1 5-3s-5-5-7-2" />
        </svg>
      );
  }
}

export default Icon;
