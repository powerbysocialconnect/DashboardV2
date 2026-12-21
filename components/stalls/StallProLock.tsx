"use client";

import Link from "next/link";
import { DashIcon } from "@/components/stalls/StallIcon";

/** What a stall sees on a Pro-only screen when its plan does not include it. No sample data. */
export function StallProLock({
  title,
  body,
  plan = "Pro",
}: {
  title: string;
  body: string;
  plan?: "Plus" | "Pro";
}) {
  return (
    <section className="pc-sd-card pc-sd-locked" aria-labelledby="pc-sd-locked-title">
      <span className="pc-sd-locked-mark">
        <DashIcon name="lock" />
      </span>
      <h2 id="pc-sd-locked-title">{title}</h2>
      <p className="pc-sd-hint">{body}</p>
      <Link href={`/dashboard/stall/plan?plan=${plan.toLowerCase()}`} className="pc-sd-btn is-primary">
        Upgrade to {plan}
      </Link>
    </section>
  );
}
