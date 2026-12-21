/**
 * Seller classification for stalls.
 *
 * The database keeps `seller_type` as `'private' | 'trader'` so all existing trader rules
 * (badge, contact details, EU withdrawal, returns) continue unchanged, while `trader_kind`
 * distinguishes `'individual'` (sole trader) from `'company'` (limited company or partnership).
 * Existing traders have `trader_kind = null` until the owner picks one — never silently default.
 */

export type StallSellerType = "private" | "trader";
export type StallTraderKind = "individual" | "company";
export type StallSellerChoice = "private" | "individual" | "company";

export type StallSellerPair = {
  seller_type: StallSellerType;
  trader_kind: StallTraderKind | null;
};

export function sellerPairToChoice(
  sellerType: string | null | undefined,
  traderKind: string | null | undefined
): StallSellerChoice | null {
  if (sellerType !== "trader") return "private";
  if (traderKind === "individual") return "individual";
  if (traderKind === "company") return "company";
  return null;
}

export function choiceToSellerPair(choice: StallSellerChoice): StallSellerPair {
  if (choice === "private") return { seller_type: "private", trader_kind: null };
  return { seller_type: "trader", trader_kind: choice };
}

export function parseSellerPair(
  sellerTypeRaw: unknown,
  traderKindRaw: unknown
): { ok: true; seller_type: StallSellerType; trader_kind: StallTraderKind | null } | { ok: false; error: string } {
  if (sellerTypeRaw === "private") {
    if (traderKindRaw !== undefined && traderKindRaw !== null) {
      return { ok: false, error: "Private sellers cannot have a business seller type." };
    }
    return { ok: true, seller_type: "private", trader_kind: null };
  }
  if (sellerTypeRaw === "trader") {
    if (traderKindRaw === "individual" || traderKindRaw === "company") {
      return { ok: true, seller_type: "trader", trader_kind: traderKindRaw };
    }
    return { ok: false, error: "Choose whether you are an individual seller or a business." };
  }
  return { ok: false, error: "Choose who is selling." };
}

/**
 * Stripe Connect Express `business_type` when creating a NEW connected account.
 * Returns `undefined` for existing traders whose `trader_kind` is null so Stripe's
 * onboarding form asks the owner directly instead of guessing.
 */
export function stripeBusinessTypeForSeller(
  sellerType: string | null | undefined,
  traderKind: string | null | undefined
): "individual" | "company" | undefined {
  if (sellerType !== "trader") return "individual";
  if (traderKind === "individual") return "individual";
  if (traderKind === "company") return "company";
  return undefined;
}

export function sellerKindLabel(
  sellerType: string | null | undefined,
  traderKind: string | null | undefined
): "Private" | "Individual" | "Business" | "Business (unspecified)" {
  if (sellerType !== "trader") return "Private";
  if (traderKind === "individual") return "Individual";
  if (traderKind === "company") return "Business";
  return "Business (unspecified)";
}

/**
 * DAC7 / UK DPR seller classification: individuals (private or sole trader) vs entities (company/partnership).
 * Existing traders with unknown `trader_kind` are flagged as `"missing"`.
 */
export function dac7SellerClassification(
  sellerType: string | null | undefined,
  traderKind: string | null | undefined
): "individual" | "entity" | "missing" {
  if (sellerType !== "trader") return "individual";
  if (traderKind === "individual") return "individual";
  if (traderKind === "company") return "entity";
  return "missing";
}
