import { domainToASCII } from "node:url";

export interface NormalisedDomainResult {
  /** Primary served host (e.g. `www.brand.com` or `shop.brand.com`) */
  primaryHost: string;
  /** Optional bare domain that 308-redirects to `primaryHost` (e.g. `brand.com`) */
  bareHost: string | null;
  /** True when user gave an apex or `www.` domain (2 rows: `www` + bare) */
  isApexPair: boolean;
}

export class DomainValidationError extends Error {
  code: string;

  constructor(message: string, code = "INVALID_DOMAIN") {
    super(message);
    this.name = "DomainValidationError";
    this.code = code;
  }
}

const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function normaliseDomain(input: string): NormalisedDomainResult {
  if (typeof input !== "string" || !input.trim()) {
    throw new DomainValidationError("Please enter a domain name.");
  }

  let raw = input.trim().toLowerCase();

  // Strip protocol if provided
  raw = raw.replace(/^[a-z]+:\/\//i, "");
  // Strip path, query, hash
  raw = raw.split(/[/?#]/)[0] || "";
  // Strip port
  raw = raw.split(":")[0] || "";
  // Strip trailing dots
  raw = raw.replace(/\.+$/, "");

  if (!raw || raw.includes(" ") || !raw.includes(".")) {
    throw new DomainValidationError("Enter a valid domain such as www.yourbrand.com.");
  }

  if (raw === "localhost" || raw.endsWith(".localhost") || raw.endsWith(".local")) {
    throw new DomainValidationError("Localhost domains cannot be connected.");
  }

  if (IPV4_RE.test(raw) || raw.includes("[") || raw.includes("]")) {
    throw new DomainValidationError("IP addresses cannot be connected as custom domains.");
  }

  const ascii = domainToASCII(raw);
  if (!ascii) {
    throw new DomainValidationError("Domain contains invalid characters.");
  }

  if (
    ascii === "pixeocommerce.com" ||
    ascii.endsWith(".pixeocommerce.com") ||
    ascii === "vercel.app" ||
    ascii.endsWith(".vercel.app")
  ) {
    throw new DomainValidationError("Platform domains (*.pixeocommerce.com / *.vercel.app) cannot be used.");
  }

  const labels = ascii.split(".");
  if (labels.length < 2 || labels.some((l) => !LABEL_RE.test(l))) {
    throw new DomainValidationError("Enter a valid domain such as www.yourbrand.com.");
  }

  const tld = labels[labels.length - 1];
  if (tld.length < 2 || /^\d+$/.test(tld)) {
    throw new DomainValidationError("Domain must end with a valid top-level domain.");
  }

  // The guide recommends .co.uk as well as single-label suffixes like .com.
  if (ascii === "co.uk") {
    throw new DomainValidationError("Enter your full .co.uk address, such as yourbrand.co.uk.");
  }
  const apexLabelCount = ascii.endsWith(".co.uk") ? 3 : 2;

  if (labels.length === apexLabelCount + 1 && labels[0] === "www") {
    const bare = labels.slice(1).join(".");
    return {
      primaryHost: ascii,
      bareHost: bare,
      isApexPair: true,
    };
  }

  if (labels.length === apexLabelCount) {
    return {
      primaryHost: `www.${ascii}`,
      bareHost: ascii,
      isApexPair: true,
    };
  }

  // Subdomain like `shop.brand.com` (3+ labels, not `www.brand.com`) -> single row
  return {
    primaryHost: ascii,
    bareHost: null,
    isApexPair: false,
  };
}
