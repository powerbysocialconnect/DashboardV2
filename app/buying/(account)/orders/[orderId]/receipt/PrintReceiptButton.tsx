"use client";

import { Printer } from "lucide-react";

export function PrintReceiptButton() {
  return (
    <button type="button" className="pc-buy-btn is-primary pc-buy-print-btn" onClick={() => window.print()}>
      <Printer size={15} strokeWidth={1.9} aria-hidden="true" />
      Print receipt
    </button>
  );
}
