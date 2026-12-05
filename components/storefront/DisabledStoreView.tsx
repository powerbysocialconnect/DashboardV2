import type { StoreGateState } from "./StoreGatePage";
import { StorefrontHoldingPage } from "./StorefrontPasswordPage";

interface DisabledStoreViewProps {
  storeName?: string;
  publicNoticeCopy?: string | null;
  state?: StoreGateState;
}

export default function DisabledStoreView({
  storeName,
  publicNoticeCopy,
  state = "disabled",
}: DisabledStoreViewProps) {
  const closed = state === "trashed";
  const publicNotice = state === "disabled" || state === "paused_full"
    ? publicNoticeCopy?.trim()
    : undefined;

  return (
    <StorefrontHoldingPage
      name={storeName}
      headline={closed ? "This store has closed" : "We'll be back soon"}
      message={publicNotice || (closed ? "This storefront is no longer open for orders." : "Please check back later.")}
    />
  );
}
