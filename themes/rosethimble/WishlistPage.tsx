"use client";

/** Saved products on this device, drawn with Rosethimble's own product cards. */
import React from "react";
import { CardWishlistPage } from "@/components/themes/shared/CardWishlistPage";
import type { PageViewData } from "@/components/themes/shared/pageViews";

export default function RosethimbleWishlist(props: PageViewData["wishlist"]) {
  return <CardWishlistPage {...props} cardLayout="centered" />;
}
