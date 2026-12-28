"use client";

import { StallFieldSelect } from "@/components/stalls/StallFieldSelect";
import type { StallBusinessContact } from "@/lib/stalls/businessContact";
import type { StallSellerChoice, StallSellerType, StallTraderKind } from "@/lib/stalls/sellerKind";
import { useStallSay } from "@/components/stalls/useActiveStall";

export type { StallSellerChoice, StallSellerType, StallTraderKind };

export const EMPTY_BUSINESS_CONTACT: StallBusinessContact = { businessName: "", email: "", phone: "", address: "" };

const SELLER_OPTIONS: ReadonlyArray<readonly [Exclude<StallSellerChoice, "company">, string, string]> = [
  ["private", "Clearing out my own stuff", "Not a business, selling second-hand or spare items"],
  ["individual", "Sole trader / Side hustle", "Selling as yourself to make a profit"],
];

const INDIVIDUAL_FIELDS: Array<{
  key: keyof StallBusinessContact;
  label: string;
  type: string;
  required: boolean;
  autoComplete: string;
}> = [
  { key: "businessName", label: "Your name or trading name", type: "text", required: true, autoComplete: "name" },
  { key: "email", label: "Email", type: "email", required: true, autoComplete: "email" },
  { key: "phone", label: "Phone (optional)", type: "tel", required: false, autoComplete: "tel" },
];

/**
 * Two plain choices for stalls: personal clear-out vs sole trader / side hustle.
 * Registered companies belong on a full PixeoCommerce website or store, not a quick-selling stall.
 */
export function StallSellerTypeFields({
  compact = false,
  sellerChoice,
  contact,
  onSellerChoice,
  onContact,
}: {
  /** Settings page: one dropdown and only the lines that matter for the choice. Setup keeps the two big options. */
  compact?: boolean;
  sellerChoice: StallSellerChoice | null;
  contact: StallBusinessContact;
  onSellerChoice: (choice: StallSellerChoice) => void;
  onContact: (contact: StallBusinessContact) => void;
}) {
  const say = useStallSay();
  const showContact = sellerChoice === "individual" || sellerChoice === "company" || sellerChoice === null;

  return (
    <section className="pc-sd-card">
      {compact ? (
        <>
          <h2>Seller type</h2>
          <div className="pc-sd-group">
            <div className="pc-sd-field">
              <label htmlFor="stall-seller-choice">How you sell</label>
              <StallFieldSelect
                id="stall-seller-choice"
                value={sellerChoice ?? ""}
                placeholder="Choose how you sell"
                onValueChange={(value) => onSellerChoice(value as StallSellerChoice)}
                options={[
                  { value: "private", label: "Private seller" },
                  { value: "individual", label: "Sole trader or side hustle" },
                  ...(sellerChoice === "company" ? [{ value: "company", label: "Registered company", disabled: true }] : []),
                ]}
              />
            </div>
          </div>
        </>
      ) : (
        <>
      <h2>Who is selling?</h2>
      <p className="pc-sd-hint">
        {say("Sole traders must show contact details on their stall.")} Verification happens automatically when you connect
        Stripe.
      </p>
      <div className="pc-sd-group" role="radiogroup" aria-label="Who is selling?">
        {SELLER_OPTIONS.map(([value, label, help]) => (
          <label key={value} className={`pc-sd-option${sellerChoice === value ? " is-selected" : ""}`}>
            <span>
              {label}
              <small>{help}</small>
            </span>
            <input
              type="radio"
              name="stall-seller-choice"
              checked={sellerChoice === value}
              onChange={() => onSellerChoice(value)}
            />
          </label>
        ))}
      </div>
      <p className="pc-sd-hint">
        Running a registered company? Use a full PixeoCommerce website or store instead. Stalls are built for quick
        selling.
      </p>
        </>
      )}
      {sellerChoice === null ? (
        <p className="pc-sd-hint" role="alert">
          {compact ? "Choose how you sell before saving seller changes." : "Pick one of the options above before saving seller changes."}
        </p>
      ) : null}
      {showContact ? (
        <div className="pc-sd-group">
          {INDIVIDUAL_FIELDS.map((field) => (
            <label key={field.key} className="pc-sd-field">
              <span>{field.label}</span>
              <input
                type={field.type}
                required={field.required}
                autoComplete={field.autoComplete}
                value={contact[field.key]}
                onChange={(e) => onContact({ ...contact, [field.key]: e.target.value })}
              />
            </label>
          ))}
          <label className="pc-sd-field">
            <span>Address</span>
            <textarea
              required
              autoComplete="street-address"
              value={contact.address}
              onChange={(e) => onContact({ ...contact, address: e.target.value })}
            />
          </label>
          <p className="pc-sd-hint">Buyers see these details on your stall. No company number is required.{compact ? " A registered company needs a full PixeoCommerce website or store." : ""}</p>
        </div>
      ) : null}
    </section>
  );
}
