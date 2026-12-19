"use client";

/** Saved products on this device, drawn with Sable Acre's own product cards. */
import React from "react";
import { CardWishlistPage } from "@/components/themes/shared/CardWishlistPage";
import type { PageViewData } from "@/components/themes/shared/pageViews";

export default function SableAcreWishlist(props: PageViewData["wishlist"]) {
  return <CardWishlistPage {...props} cardLayout="left" />;
}
