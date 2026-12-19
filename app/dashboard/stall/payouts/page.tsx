"use client";

import { StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall } from "@/components/stalls/useActiveStall";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import { BUYER_PROTECTION_FORMULA_LABEL, BUYER_PROTECTION_LEGAL_NOTE } from "@/lib/stalls/pricing";

export default function StallPayoutsPage() {
  const stall = useActiveStall();
  return (
    <>
      <StallPageHead title="Payouts" badge={`${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`} />
      <div className="pc-sd-columns">
        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>Payouts are not open yet</h2>
            <p className="pc-sd-hint">
              You will connect your bank here when stall checkout opens. Nothing is being collected or held for you
              today.
            </p>
            <button type="button" className="pc-sd-btn is-primary" disabled>
              Connect your bank
            </button>
          </section>
        </div>
        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>What you will get</h2>
            <ul className="pc-sd-list">
              <li>You receive the full item price and postage. The seller fee is 0%.</li>
              <li>The buyer pays Buyer Protection on top: {BUYER_PROTECTION_FORMULA_LABEL}.</li>
            </ul>
            <p className="pc-sd-hint">{BUYER_PROTECTION_LEGAL_NOTE}</p>
          </section>
        </div>
      </div>
    </>
  );
}
