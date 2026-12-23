"use client";

import React from "react";
import { CartDrawer } from "@/components/themes/shared/CartDrawer";
import { useBagWords } from "./Sections";
import { Icon, Mark } from "./parts";

/** The shared bag and checkout, drawn in Onyx Row's style. */
export default function OnyxCartDrawer() {
  const words = useBagWords();
  return (
    <CartDrawer
      look={{
        modal: true,
        deliveryBeforeDiscount: true,
        deliveryRow: true,
        actionIcon: <Icon name="arrow" />,
        empty: (close) => (
          <Mark id="onyx_bag" label="Bag">
            <div data-pc-bag="empty" className="ox-bag-empty">
              <Icon name="bag" />
              <h3 className="ox-display">{words.emptyTitle}</h3>
              <button type="button" className="ox-btn" onClick={close}>{words.emptyButton}</button>
            </div>
          </Mark>
        ),
      }}
    />
  );
}
