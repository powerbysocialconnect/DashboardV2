import React from "react";
import { str } from "@/components/themes/shop-kit/shared";

const SAMPLE_BRAND = "DEAD REGISTER";

/** The store's own logo, else the sample mark for the sample brand, else the store name in type. */
export default function BrandMark({
  store,
  brandName,
  ink,
  width,
  height,
  textClassName,
  textProps = {},
}: {
  store: any;
  brandName: string;
  ink: "ink" | "paper";
  width: number;
  height: number;
  textClassName: string;
  textProps?: Record<string, unknown>;
}) {
  const own = str(store?.logo_url);
  if (own) return <img src={own} alt={brandName} />;
  if (brandName.toUpperCase() === SAMPLE_BRAND) {
    return <img src={`/themes/overprint/logo/dead-register-stacked-${ink}.svg`} alt={brandName} width={width} height={height} />;
  }
  return (
    <span className={textClassName} {...textProps}>
      {brandName}
    </span>
  );
}
