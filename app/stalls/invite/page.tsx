import type { Metadata } from "next";
import { Suspense } from "react";
import { StallInviteAccept } from "@/components/stalls/StallInviteAccept";

export const metadata: Metadata = {
  title: "Co-owner invite | PixeoCommerce",
  robots: { index: false, follow: false },
};

export default function StallInvitePage() {
  return (
    <Suspense fallback={null}>
      <StallInviteAccept />
    </Suspense>
  );
}
