/**
 * PLACEHOLDER (Kai). Orion replaces this file with the real Vercel Registrar client. It must export
 * `vercelRegistrar` implementing `DomainRegistrar` from lib/stalls/domainRegistrar.ts.
 * Until then, the real registrar refuses every call, so nothing can be bought by accident.
 */
import { RegistrarError, type DomainRegistrar } from "@/lib/stalls/domainRegistrar";

const notReady = () => {
  throw new RegistrarError("The Vercel registrar client is not built yet.", "PURCHASE_NOT_AVAILABLE", false);
};

export const vercelRegistrar: DomainRegistrar = {
  name: "vercel",
  check: async () => notReady(),
  buy: async () => notReady(),
  setAutoRenew: async () => notReady(),
  status: async () => notReady(),
};
