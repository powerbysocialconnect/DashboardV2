"use client";

import { useActiveStall } from "@/components/stalls/useActiveStall";
import { SubscribersManager } from "@/components/dashboard/SubscribersManager";

export default function StallSubscribersPage() {
  const stall = useActiveStall();

  return (
    <SubscribersManager
      storeId={stall.id}
      kind="stall"
      billingHref="/dashboard/stall/plan"
    />
  );
}
