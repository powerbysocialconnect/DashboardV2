"use client";

import type { StallBusinessContact } from "@/lib/stalls/businessContact";

export type StallSellerType = "private" | "trader";

export const EMPTY_BUSINESS_CONTACT: StallBusinessContact = { businessName: "", email: "", phone: "", address: "" };

const FIELDS: Array<{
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

/** Private or Business seller, with the contact details the law asks business sellers to show. */
export function StallSellerTypeFields({
  sellerType,
  contact,
  onSellerType,
  onContact,
}: {
  sellerType: StallSellerType;
  contact: StallBusinessContact;
  onSellerType: (type: StallSellerType) => void;
  onContact: (contact: StallBusinessContact) => void;
}) {
  return (
    <section className="pc-sd-card">
      <h2>Who is selling?</h2>
      <p className="pc-sd-hint">
        Business sellers must show a &ldquo;Business seller&rdquo; badge and contact details on their stall.
      </p>
      <div className="pc-sd-group" role="radiogroup" aria-label="Seller type">
        {(
          [
            ["private", "Private seller", "Selling your own things"],
            ["trader", "Business seller", "Buying or making things to sell"],
          ] as const
        ).map(([value, label, help]) => (
          <label key={value} className={`pc-sd-option${sellerType === value ? " is-selected" : ""}`}>
            <span>
              {label}
              <small>{help}</small>
            </span>
            <input
              type="radio"
              name="stall-seller-type"
              checked={sellerType === value}
              onChange={() => onSellerType(value)}
            />
          </label>
        ))}
      </div>
      {sellerType === "trader" ? (
        <div className="pc-sd-group">
          {FIELDS.map((field) => (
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
            <span>Business address</span>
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
