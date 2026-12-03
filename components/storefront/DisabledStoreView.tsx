import React from "react";
import StoreGatePage, { type StoreGateState } from "./StoreGatePage";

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
  return (
    <StoreGatePage
      state={state}
      storeName={storeName}
      publicNoticeCopy={publicNoticeCopy}
    />
  );
}
