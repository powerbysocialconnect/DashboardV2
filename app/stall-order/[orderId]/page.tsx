import type { Metadata } from "next";
import BuyerStallOrderClient from "./BuyerStallOrderClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your stall order — PixeoCommerce",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function BuyerStallOrderPage() {
  return (
    <main>
      <BuyerStallOrderClient />
    </main>
  );
}
