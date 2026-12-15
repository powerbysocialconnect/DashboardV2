import type { StoreGateState } from "./StoreGatePage";
import { StorefrontHoldingPage } from "./StorefrontPasswordPage";
import { siteWords } from "@/lib/dashboard/siteWords";

interface DisabledStoreViewProps {
  storeName?: string;
  publicNoticeCopy?: string | null;
  state?: StoreGateState;
  isWebsite?: boolean;
}

export default function DisabledStoreView({
  storeName,
  publicNoticeCopy,
  state = "disabled",
  isWebsite = false,
}: DisabledStoreViewProps) {
  const w = siteWords(isWebsite);
  const closed = state === "trashed";
  const publicNotice = state === "disabled" || state === "paused_full"
    ? publicNoticeCopy?.trim()
    : undefined;

  return (
    <StorefrontHoldingPage
      name={storeName}
      isWebsite={isWebsite}
      headline={closed ? `This ${w.site} has closed` : "We'll be back soon"}
      message={publicNotice || (closed ? (isWebsite ? "This website is no longer online." : "This storefront is no longer open for orders.") : "Please check back later.")}
    />
  );
}
