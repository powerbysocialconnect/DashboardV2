"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";

export default function OverprintProductCard({
  product,
  extraFooter,
}: {
  product: any;
  extraFooter?: React.ReactNode;
}) {
  const { currency } = useStorefront();
  const getStoreLink = useStoreLink();
  const words = useKitSection("product_cards");
  const price = getCardPrice(product);
  const onSale = Boolean(price.wasPrice && price.wasPrice > price.price);
  const saleLabel = onSale ? str(words.saleLabel, "Sale") : "";
  const hoverCta = str(words.hoverCtaLabel, "View product");
  const frontImg = product.card_image || getProductCardImageSrc(product.image_urls ?? product.images);
  const backImg =
    str(product.custom_content?.back_image) ||
    (Array.isArray(product.image_urls) && product.image_urls.length > 1 ? str(product.image_urls[1]) : "");
  const href = getStoreLink(productPath(product));

  const swatchMap: Record<string, string> = product.custom_content?.swatches ?? {};
  const colourGroup = Array.isArray(product.product_option_groups)
    ? product.product_option_groups.find((g: any) => /colou?r/i.test(String(g?.name ?? "")))
    : null;
  const dots: string[] = Array.isArray(colourGroup?.product_option_values)
    ? colourGroup.product_option_values
        .map((v: any) => swatchMap[String(v?.value ?? "")] || "")
        .filter(Boolean)
        .slice(0, 4)
    : [];

  return (
    <article className={`op-card${backImg ? " has-back" : ""}`}>
      <div className="op-card-media">
        {saleLabel ? <span className="op-sale-badge">{saleLabel}</span> : null}
        <WishlistButton productId={product.id} variant="overlay" className="op-card-wish" />
        <Link href={href} className="op-card-img-link" aria-label={product.name}>
          {frontImg ? <img className="op-card-img op-card-img--front" src={frontImg} alt={product.name} loading="lazy" /> : null}
          {backImg ? <img className="op-card-img op-card-img--back" src={backImg} alt={`${product.name} back view`} loading="lazy" /> : null}
        </Link>
        <Link href={href} className="op-card-hover-cta">
          <span>{hoverCta}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <div className="op-card-info">
        <Link href={href}>
          <h3 className="op-card-title">{product.name}</h3>
        </Link>
        <div className="op-card-price">
          <span>{formatPrice(price.price, currency)}</span>
          {onSale ? <span className="op-card-compare">{formatPrice(price.wasPrice as number, currency)}</span> : null}
        </div>
        {dots.length > 0 ? (
          <div className="op-card-dots" aria-hidden="true">
            {dots.map((hex, i) => (
              <span key={`${hex}-${i}`} className="op-swatch-dot" style={{ background: hex }} />
            ))}
          </div>
        ) : null}
      </div>
      {extraFooter}
    </article>
  );
}
