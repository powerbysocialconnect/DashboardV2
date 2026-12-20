import type { Metadata } from "next";
import "@/components/stalls/stall-dashboard.css";

export const metadata: Metadata = { title: "Your buying", robots: { index: false, follow: false } };

export default function BuyingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
