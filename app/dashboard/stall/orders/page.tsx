"use client";

import { StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall } from "@/components/stalls/useActiveStall";
import { getStallPlanLimits } from "@/lib/stalls/plans";

export default function StallOrdersPage() {
  const stall = useActiveStall();
  return (
    <>
      <StallPageHead title="Orders" badge={`${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`} />
      <section className="pc-sd-card">
        <h2>No orders yet</h2>
        <p className="pc-sd-hint">
          Buyers cannot pay on stalls yet. When stall checkout opens, each order will show here with the buyer&apos;s
          address and what to post.
        </p>
      </section>
    </>
  );
}
