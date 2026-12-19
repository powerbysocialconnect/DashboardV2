"use client";

import { ProjectChatWidget } from "@/components/dashboard/ProjectChatWidget";
import { StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall } from "@/components/stalls/useActiveStall";
import { getStallPlanLimits } from "@/lib/stalls/plans";

export default function StallMessagesPage() {
  const stall = useActiveStall();
  return (
    <>
      <StallPageHead title="Messages" badge={`${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`} />
      <div className="pc-sd-column">
        <section className="pc-sd-card">
          <h2>Buyer messages are not open yet</h2>
          <p className="pc-sd-hint">
            Questions and offers from buyers will show here. Until then the Message button on your stall tells buyers
            that messages are not open.
          </p>
        </section>
        <ProjectChatWidget storeId={stall.id} mode="embedded" />
      </div>
    </>
  );
}
