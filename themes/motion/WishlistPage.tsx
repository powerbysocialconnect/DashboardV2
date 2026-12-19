"use client";

/** Saved products on this device, drawn with Motion's own product cards. */
import React from "react";
import { CardWishlistPage } from "@/components/themes/shared/CardWishlistPage";
import type { PageViewData } from "@/components/themes/shared/pageViews";

export default function MotionWishlist(props: PageViewData["wishlist"]) {
  return <CardWishlistPage {...props} cardLayout="left" />;
}
