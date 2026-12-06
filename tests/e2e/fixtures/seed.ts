// Seed values from Orion's SEED_CONTRACT.md (deterministic in supabase/seed.sql).
// Emails and UUIDs are fixed local values, not secrets. Passwords come from env (OpenBot Vault
// logins "PixeoCommerce Local Admin" / "PixeoCommerce Local Owner"); they are never stored here.

import { requireEnv } from "./env";

export const seed = {
  // Users (contract section 2)
  adminEmail: "admin@pixeocommerce.local",
  adminPassword: () => requireEnv("E2E_ADMIN_PASSWORD"),
  ownerEmail: "owner@pixeocommerce.local",
  ownerPassword: () => requireEnv("E2E_OWNER_PASSWORD"),

  // Stores (contract section 3). The owner owns both stores.
  driptoniaStoreId: "22222222-2222-4222-8222-222222222201",
  driptoniaSubdomain: "driptonia-test",
  northStoreId: "22222222-2222-4222-8222-222222222202",
  northSubdomain: "north-test",

  // Products (contract section 5)
  ownerProductId: "44444444-4444-4444-8444-444444444401", // Core Heavyweight Hoodie (driptonia-test)
  northProductId: "44444444-4444-4444-8444-444444444409", // North Essential Tee
};
