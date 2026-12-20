import type { Metadata } from "next";
import { DemoStallView } from "@/components/stalls/demo/DemoStallView";

// The stall reads ?pf= (item page, cart) from the address, so the page renders per request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Try a demo stall | PixeoCommerce",
  description: "See what a PixeoCommerce stall looks like before you sign up.",
  robots: { index: false, follow: false },
};

export default function DemoStallPage() {
  return <DemoStallView />;
}
