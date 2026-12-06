export const DOMAIN_STATUSES = {
  pending: { label: "Pending DNS", description: "Waiting for your provider’s records to point here." },
  verifying: { label: "Verifying", description: "We’re checking the records and confirming you control this address." },
  securing: { label: "Securing", description: "We’re adding HTTPS so visitors get a secure connection." },
  live: { label: "Live", description: "Visitors can reach your store securely at this address." },
  error: { label: "Error", description: "We couldn’t finish connecting this address." },
};

interface DomainState {
  verification_status: "pending" | "verifying" | "verified" | "failed" | "removed";
  ssl_status: "pending" | "active" | "failed";
  last_error?: string | null;
}

const WAITING_FOR_DNS = "DNS records are not yet pointing to PixeoCommerce.";

export function getDomainStatus(domain: DomainState): keyof typeof DOMAIN_STATUSES {
  if (domain.verification_status === "failed" || domain.ssl_status === "failed") return "error";
  if (domain.verification_status === "verified" && domain.ssl_status === "active") return "live";
  if (domain.last_error && domain.last_error !== WAITING_FOR_DNS) return "error";
  if (domain.verification_status === "verified") return "securing";
  if (domain.verification_status === "verifying") return "verifying";
  return "pending";
}

export function describeDomainError(error?: string | null) {
  if (!error) return null;
  if (/not authorized|unauthorized|forbidden/i.test(error)) {
    return "PixeoCommerce couldn’t register or check this address. Contact support for help.";
  }
  return error;
}
