export type AccountHubIllustrationKind = "orders" | "messages" | "details" | "returns";

/** Hand-drawn Account hub illustrations by Iris (52px, light default, switches via .pc-buy[data-theme="dark"]). */
export function AccountHubIllustration({ kind }: { kind: AccountHubIllustrationKind }) {
  return (
    <svg
      className="pc-buy-illu"
      width="52"
      height="52"
      viewBox="0 0 56 56"
      aria-hidden="true"
      focusable="false"
    >
      {kind === "orders" ? (
        <>
          <g className="pc-buy-illu-light" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
            <path d="M7 21 28 10l22 9-1 25-19 10-22-9z" fill="#FAF7F2" stroke="#18181B" />
            <path d="m7 21 22 10 21-12M29 31l1 23" fill="none" stroke="#18181B" />
            <path d="m16 16 21 10v9l5-2v-9L21 13z" fill="#F4B6A6" stroke="#984A39" />
            <path d="m12 28 7 3m-6 2 4 2" stroke="#3F546D" />
            <path d="m34 42 10-5v6l-10 5z" fill="#FFFDFA" stroke="#984A39" />
            <path d="m4 13 4 1m2-8 2 4m40 40 4 1" stroke="#984A39" />
          </g>
          <g className="pc-buy-illu-dark" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
            <path d="M7 21 28 10l22 9-1 25-19 10-22-9z" fill="#17171A" stroke="#FAF9F6" />
            <path d="m7 21 22 10 21-12M29 31l1 23" fill="none" stroke="#FAF9F6" />
            <path d="m16 16 21 10v9l5-2v-9L21 13z" fill="#3E3A3B" stroke="#F4B6A6" />
            <path d="m12 28 7 3m-6 2 4 2" stroke="#BACFE9" />
            <path d="m34 42 10-5v6l-10 5z" fill="#222225" stroke="#F4B6A6" />
            <path d="m4 13 4 1m2-8 2 4m40 40 4 1" stroke="#F4B6A6" />
          </g>
        </>
      ) : null}

      {kind === "messages" ? (
        <>
          <g className="pc-buy-illu-light" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
            <path d="M15 35 22 19l26-4 6 19-1 14-12-4-24 3z" fill="#F4B6A6" stroke="#984A39" />
            <path d="M9 11c8-3 25-3 32 0l3 6-1 15c-3 6-15 8-24 7L9 45l1-10c-5-3-6-10-5-15 0-4 2-7 4-9z" fill="#FFFDFA" stroke="#18181B" />
            <path d="m14 20 20-1m-20 7 16-1m-16 7 10-1" stroke="#3F546D" />
            <path d="m47 8 3-4m1 8 5-2m-31 42 5 1" stroke="#984A39" />
          </g>
          <g className="pc-buy-illu-dark" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
            <path d="M15 35 22 19l26-4 6 19-1 14-12-4-24 3z" fill="#3E3A3B" stroke="#F4B6A6" />
            <path d="M9 11c8-3 25-3 32 0l3 6-1 15c-3 6-15 8-24 7L9 45l1-10c-5-3-6-10-5-15 0-4 2-7 4-9z" fill="#222225" stroke="#FAF9F6" />
            <path d="m14 20 20-1m-20 7 16-1m-16 7 10-1" stroke="#BACFE9" />
            <path d="m47 8 3-4m1 8 5-2m-31 42 5 1" stroke="#F4B6A6" />
          </g>
        </>
      ) : null}

      {kind === "details" ? (
        <>
          <g className="pc-buy-illu-light" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
            <path d="m9 17 40-4 5 30-42 5z" fill="#F4B6A6" stroke="#984A39" />
            <path d="m6 14 41-3 4 30-42 5z" fill="#FFFDFA" stroke="#18181B" />
            <path d="m12 20 16-1 2 18-16 2z" fill="#FAF7F2" stroke="#235C48" />
            <path d="M18 28c-1-2 0-5 2-5s4 2 4 4-1 4-3 4-2-1-3-3zm-2 8c1-5 8-6 10-1" fill="none" stroke="#235C48" />
            <path d="m33 21 9-1m-8 6 10-1m-9 6 7-1" stroke="#3F546D" />
            <path d="m16 9-2-5m7 4 2-4m20 47 4 1" stroke="#984A39" />
          </g>
          <g className="pc-buy-illu-dark" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
            <path d="m9 17 40-4 5 30-42 5z" fill="#3E3A3B" stroke="#F4B6A6" />
            <path d="m6 14 41-3 4 30-42 5z" fill="#222225" stroke="#FAF9F6" />
            <path d="m12 20 16-1 2 18-16 2z" fill="#17171A" stroke="#A9D9C6" />
            <path d="M18 28c-1-2 0-5 2-5s4 2 4 4-1 4-3 4-2-1-3-3zm-2 8c1-5 8-6 10-1" fill="none" stroke="#A9D9C6" />
            <path d="m33 21 9-1m-8 6 10-1m-9 6 7-1" stroke="#BACFE9" />
            <path d="m16 9-2-5m7 4 2-4m20 47 4 1" stroke="#F4B6A6" />
          </g>
        </>
      ) : null}

      {kind === "returns" ? (
        <>
          <g className="pc-buy-illu-light" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
            <path d="m14 25 17-8 18 7-1 20-16 9-17-7z" fill="#FAF7F2" stroke="#18181B" />
            <path d="m14 25 17 8 18-9M31 33l1 20" fill="none" stroke="#18181B" />
            <path d="m33 24 8 4v8l-5 2v-8l-8-4z" fill="#F4B6A6" stroke="#984A39" />
            <path d="M13 18c7-10 22-12 34-7m-34 7 1-8m-1 8 9-1" fill="none" stroke="#984A39" strokeWidth="2.4" />
            <path d="m20 35 7 3m-6 2 4 2" stroke="#3F546D" />
            <path d="m6 31 4 1m41 16 4 2m-1-6 3 1" stroke="#984A39" />
          </g>
          <g className="pc-buy-illu-dark" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
            <path d="m14 25 17-8 18 7-1 20-16 9-17-7z" fill="#17171A" stroke="#FAF9F6" />
            <path d="m14 25 17 8 18-9M31 33l1 20" fill="none" stroke="#FAF9F6" />
            <path d="m33 24 8 4v8l-5 2v-8l-8-4z" fill="#3E3A3B" stroke="#F4B6A6" />
            <path d="M13 18c7-10 22-12 34-7m-34 7 1-8m-1 8 9-1" fill="none" stroke="#F4B6A6" strokeWidth="2.4" />
            <path d="m20 35 7 3m-6 2 4 2" stroke="#BACFE9" />
            <path d="m6 31 4 1m41 16 4 2m-1-6 3 1" stroke="#F4B6A6" />
          </g>
        </>
      ) : null}
    </svg>
  );
}
