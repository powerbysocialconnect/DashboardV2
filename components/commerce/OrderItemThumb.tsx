"use client";

import { useState } from "react";
import { Package } from "lucide-react";

// Square product photo for an order line. Shows a neutral placeholder when
// there is no image or the image fails to load.
export function OrderItemThumb({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        aria-hidden="true"
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border bg-muted"
      >
        <Package className="h-5 w-5 text-muted-foreground" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="h-14 w-14 shrink-0 rounded-lg border object-cover"
    />
  );
}
