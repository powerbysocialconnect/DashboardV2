"use client";

import type { StallBusinessContact } from "@/lib/stalls/businessContact";
import type { StallSellerChoice, StallSellerType, StallTraderKind } from "@/lib/stalls/sellerKind";

export type { StallSellerChoice, StallSellerType, StallTraderKind };

export const EMPTY_BUSINESS_CONTACT: StallBusinessContact = { businessName: "", email: "", phone: "", address: "" };

const SELLER_OPTIONS: ReadonlyArray<readonly [StallSellerChoice, string, string]> = [
  ["private", "Private seller", "Selling your own things"],
  ["individual", "Individual seller", "Self-employed, selling as yourself (sole trader)"],
  ["company", "Business", "Limited company or partnership"],
];

const COMPANY_FIELDS: Array<{
  key: keyof StallBusinessContact;
  label: string;
  type: string;
  required: boolean;
  autoComplete: string;
}> = [
  { key: "businessName", label: "Business name", type: "text", required: true, autoComplete: "organization" },
  { key: "email", label: "Business email", type: "email", required: true, autoComplete: "email" },
  { key: "phone", label: "Business phone (optional)", type: "tel", required: false, autoComplete: "tel" },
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
 * Private seller, Individual seller (sole trader), or Business (limited company or partnership),
 * with the contact details the law asks business sellers to show on their stall.
 */
export function StallSellerTypeFields({
  sellerChoice,
  contact,
  onSellerChoice,
  onContact,
}: {
  sellerChoice: StallSellerChoice | null;
  contact: StallBusinessContact;
  onSellerChoice: (choice: StallSellerChoice) => void;
  onContact: (contact: StallBusinessContact) => void;
}) {
  const isIndividual = sellerChoice === "individual";
  const showContact = sellerChoice === "individual" || sellerChoice === "company" || sellerChoice === null;
  const fields = isIndividual ? INDIVIDUAL_FIELDS : COMPANY_FIELDS;

  return (
    <section className="pc-sd-card">
      <h2>Who is selling?</h2>
      <p className="pc-sd-hint">
        Individual sellers and businesses must show a &ldquo;Business seller&rdquo; badge and contact details on their
        stall.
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
      {sellerChoice === null ? (
        <p className="pc-sd-hint" role="alert">
          Choose whether you are an individual seller or a business before saving.
        </p>
      ) : null}
      {showContact ? (
        <div className="pc-sd-group">
          {fields.map((field) => (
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
            <span>{isIndividual ? "Address" : "Business address"}</span>
            <textarea
              required
              autoComplete="street-address"
              value={contact.address}
              onChange={(e) => onContact({ ...contact, address: e.target.value })}
            />
          </label>
          <p className="pc-sd-hint">Buyers see these details on your stall.</p>
        </div>
      ) : null}
    </section>
  );
}
