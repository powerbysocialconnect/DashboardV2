"use client";

/** Saved products on this device, drawn with It Girl's card style. */
import React from "react";
import { CardWishlistPage } from "@/components/themes/shared/CardWishlistPage";
import type { PageViewData } from "@/components/themes/shared/pageViews";

export default function ItGirlWishlist(props: PageViewData["wishlist"]) {
  return <CardWishlistPage {...props} cardLayout="centered" />;
}
