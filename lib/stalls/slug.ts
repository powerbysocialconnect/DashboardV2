/**
 * PixeoCommerce Stalls — Subdomain / Slug Validation for free `name.pixeocommerce.com` links.
 */

import { isReservedSubdomain } from "@/lib/stores/subdomain";

/** Names kept back for stalls, on top of the platform's own reserved list. */
export const RESERVED_STALL_SLUGS = new Set([
  "www",
  "admin",
  "app",
  "api",
  "dashboard",
  "demos",
  "demo",
  "stalls",
  "stall",
  "store",
  "stores",
  "shop",
  "shops",
  "mail",
  "email",
  "support",
  "help",
  "billing",
  "status",
  "blog",
  "docs",
  "cdn",
  "static",
  "assets",
  "media",
  "pixeo",
  "pixeocommerce",
  "auth",
  "login",
  "signup",
  "account",
  "settings",
  "checkout",
  "cart",
  "orders",
  "root",
  "localhost",
  "test",
]);

export function normalizeStallSlug(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface SlugValidationResult {
  valid: boolean;
  slug: string;
  error?: string;
}

export function validateStallSlug(raw: string): SlugValidationResult {
  const slug = normalizeStallSlug(raw);
  if (slug.length < 3) {
    return { valid: false, slug, error: "Link name must be at least 3 characters." };
  }
  if (slug.length > 32) {
    return { valid: false, slug, error: "Link name must be 32 characters or fewer." };
  }
  if (!/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(slug)) {
    return {
      valid: false,
      slug,
      error: "Use lowercase letters, numbers, and hyphens only.",
    };
  }
  if (RESERVED_STALL_SLUGS.has(slug) || isReservedSubdomain(slug)) {
    return { valid: false, slug, error: "That link name is reserved. Try another." };
  }
  return { valid: true, slug };
}
