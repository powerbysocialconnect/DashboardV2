import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";
import { checkDomain, connectDomain } from "@/lib/domains/service";
import { autoRegistrar } from "./domainRegistrar";
import { emailDomainLive } from "./domainEmail";
import type { PurchaseDeps } from "./domainPurchase";

/** The real connections for the domain purchase code. Routes and the webhook call this; tests pass fakes. */
export async function realPurchaseDeps(admin: SupabaseClient, actorId: string): Promise<PurchaseDeps> {
  return {
    stripe,
    registrar: await autoRegistrar(),
    connect: async (storeId, domain, userId) => {
      await connectDomain(storeId, domain, userId, "admin", {
        skipPlanCheckReason: "Domain bought through PixeoCommerce",
        skipRateLimit: true,
      });
    },
    verify: async (domainId) => {
      await checkDomain(domainId, actorId, { skipRateLimit: true });
    },
    notifyActive: async (order) => {
      let email: string | null = null;
      try {
        const res = await admin.auth.admin.getUserById(order.user_id);
        email = res.data?.user?.email ?? null;
      } catch {
        email = null;
      }
      await emailDomainLive(order, email);
    },
  };
}
