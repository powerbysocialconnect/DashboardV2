"use client";

/**
 * A product photo in a frame of another shape. A tall photo is shown whole with its side
 * edges faded into the display background, so no lighter box shows around it. A square photo
 * (a packshot) is shown whole on white. Any other photo fills the frame.
 */
import React, { useCallback, useState } from "react";

export default function FitPhoto({ src, alt, className, eager }: { src: string; alt: string; className?: string; eager?: boolean }) {
  const [fit, setFit] = useState<"rv-whole" | "rv-pack" | "rv-fill">("rv-whole");
  const measure = useCallback((img: HTMLImageElement | null) => {
    if (!img?.naturalHeight) return;
    const frame = img.parentElement?.getBoundingClientRect();
    if (!frame?.height) return;
    const shape = img.naturalWidth / img.naturalHeight;
    if (shape > 0.95 && shape < 1.05) setFit("rv-pack");
    else setFit(shape < (frame.width / frame.height) * 0.9 ? "rv-whole" : "rv-fill");
  }, []);
  // A photo already loaded before the page became interactive never fires onLoad.
  const ref = useCallback((img: HTMLImageElement | null) => (img?.complete ? measure(img) : undefined), [measure]);

  return (
    <img
      ref={ref}
      data-fit=""
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      onLoad={(event) => measure(event.currentTarget)}
      className={[fit, className].filter(Boolean).join(" ")}
    />
  );
}
