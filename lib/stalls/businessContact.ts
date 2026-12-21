/** Contact details a business seller must show (Consumer Contracts Regulations 2013). */
export interface StallBusinessContact {
  businessName: string;
  email: string;
  phone: string;
  address: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseBusinessContact(
  raw: unknown,
  traderKind?: "individual" | "company" | null
): { ok: true; contact: StallBusinessContact } | { ok: false; error: string } {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const text = (key: string, max: number) => (typeof body[key] === "string" ? (body[key] as string).trim().slice(0, max) : "");
  const contact: StallBusinessContact = {
    businessName: text("businessName", 120),
    email: text("email", 200),
    phone: text("phone", 40),
    address: text("address", 300),
  };
  const isIndividual = traderKind === "individual";
  if (!contact.businessName) {
    return {
      ok: false,
      error: isIndividual
        ? "Enter your name or trading name. Business sellers must show it."
        : "Enter your business name. Business sellers must show it.",
    };
  }
  if (!EMAIL_RE.test(contact.email)) {
    return {
      ok: false,
      error: isIndividual
        ? "Enter an email buyers can write to."
        : "Enter a business email buyers can write to.",
    };
  }
  if (contact.address.length < 8) {
    return {
      ok: false,
      error: isIndividual
        ? "Enter your address. Business sellers must show it."
        : "Enter your business address. Business sellers must show it.",
    };
  }
  return { ok: true, contact };
}
