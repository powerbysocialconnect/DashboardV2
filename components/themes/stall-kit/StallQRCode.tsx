"use client";

import React, { useMemo } from "react";
import { encodeQr } from "@/lib/stalls/qr";

/** White space a scanner needs around the code, in squares. */
const QUIET = 4;

/** A scannable QR code for the stall's link. Previews can pass the theme's own sample picture instead. */
export function StallQRCode({
  url,
  fallbackImageSrc,
  alt,
}: {
  url: string;
  fallbackImageSrc?: string;
  alt: string;
}) {
  const matrix = useMemo(() => (fallbackImageSrc ? null : encodeQr(url)), [url, fallbackImageSrc]);
  if (fallbackImageSrc) return <img src={fallbackImageSrc} alt={alt} />;
  if (!matrix) return null;

  const size = matrix.length + QUIET * 2;
  const path = matrix
    .flatMap((row, r) => row.map((on, c) => (on ? `M${c + QUIET} ${r + QUIET}h1v1h-1z` : "")))
    .join("");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={alt} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" />
    </svg>
  );
}

/** Saves the QR code as a picture. Returns false when the browser could not make it. */
export function downloadStallQR(url: string, filenameBase: string, fallbackImageSrc?: string): boolean {
  if (typeof window === "undefined") return false;
  const link = document.createElement("a");
  link.download = `${filenameBase || "stall"}-qr.png`;
  if (fallbackImageSrc) {
    link.href = fallbackImageSrc;
    link.click();
    return true;
  }

  const matrix = encodeQr(url);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!matrix || !ctx) return false;
  const scale = 24;
  canvas.width = canvas.height = (matrix.length + QUIET * 2) * scale;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "black";
  matrix.forEach((row, r) =>
    row.forEach((on, c) => {
      if (on) ctx.fillRect((c + QUIET) * scale, (r + QUIET) * scale, scale, scale);
    })
  );
  link.href = canvas.toDataURL("image/png");
  link.click();
  return true;
}
