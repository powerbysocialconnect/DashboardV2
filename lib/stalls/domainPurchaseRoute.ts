import { NextResponse } from "next/server";
import { StallBillingError } from "./stallBilling";
import { DomainPurchaseError } from "./domainPurchase";
import { domainFail } from "./domainRoute";

export function purchaseFail(err: unknown) {
  if (err instanceof DomainPurchaseError) {
    return NextResponse.json({ error: err.message, code: err.code, ...(err.extra ?? {}) }, { status: err.status });
  }
  if (err instanceof StallBillingError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
  }
  return domainFail(err);
}
