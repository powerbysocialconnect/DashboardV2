import type { Metadata } from "next";
import StoreGatePage, { type StoreGateState } from "@/components/storefront/StoreGatePage";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Store Unavailable | PixeoCommerce",
    robots: {
      index: false,
      follow: false,
    },
  };
}

const VALID_GATE_STATES = new Set<StoreGateState>([
  "disabled",
  "suspended_unpaid",
  "paused_full",
  "trashed",
]);

export default async function StoreGateRoute(props: {
  searchParams: Promise<{ state?: string; notice?: string }>;
}) {
  const searchParams = await props.searchParams;
  const rawState = searchParams.state as StoreGateState | undefined;
  const state: StoreGateState =
    rawState && VALID_GATE_STATES.has(rawState) ? rawState : "disabled";

  const publicNoticeCopy =
    state === "paused_full" && typeof searchParams.notice === "string"
      ? searchParams.notice
      : null;

  return <StoreGatePage state={state} publicNoticeCopy={publicNoticeCopy} />;
}
