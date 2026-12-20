const PATHS = {
  box: "M4 7l8-4 8 4v10l-8 4-8-4ZM4 7l8 4 8-4M12 11v10",
  chat: "M21 11.5a8.4 8.4 0 0 1-9 8.5 10 10 0 0 1-3.5-.6L3 21l1.6-5A8 8 0 0 1 3 11.5 8.5 8.5 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5Z",
  user: "M5 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  left: "m12 5-7 7 7 7M5 12h14",
  arrow: "M5 12h14m-7-7 7 7-7 7",
  chevron: "m9 6 6 6-6 6",
  check: "m5 12 4 4L19 6",
  tag: "M20.6 13.4 12 22l-9-9V4h9zM7.5 8h.01",
  download: "M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4",
};

export function BuyIcon({ name, size = 18 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.6h3.3c1.9-1.8 2.9-4.3 2.9-7.5Z" />
      <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.3l-3.3-2.6c-.9.6-2 1-3.4 1a6 6 0 0 1-5.7-4.2H3v2.7A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.3 13.9a6 6 0 0 1 0-3.8V7.4H3a10 10 0 0 0 0 9.2l3.3-2.7Z" />
      <path fill="#EA4335" d="M12 5.9c1.5 0 2.9.5 4 1.6l3-3A10 10 0 0 0 3 7.4l3.3 2.7A6 6 0 0 1 12 5.9Z" />
    </svg>
  );
}

/** An item photo, or a plain tile when there is none. */
export function ItemPhoto({ src, digital = false, size }: { src?: string | null; digital?: boolean; size: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="pc-buy-photo" src={src} alt="" width={size} height={size} style={{ width: size, height: size }} />
  ) : (
    <span className="pc-buy-photo is-tile" style={{ width: size, height: size }}>
      <BuyIcon name={digital ? "download" : "box"} size={Math.round(size * 0.46)} />
    </span>
  );
}
