import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";
import { checkDomain, connectDomain } from "@/lib/domains/service";
import { autoRegistrar } from "./domainRegistrar";
import { emailAdminDomainAlert, emailDomainLive, emailDomainRenewalReminder } from "./domainEmail";
import type { PurchaseDeps } from "./domainPurchase";

/** The real connections for the domain purchase code. Routes and the webhook call this; tests pass fakes. */
export async function realPurchaseDeps(admin: SupabaseClient, actorId: string): Promise<PurchaseDeps> {
  const ownerOf = async (order: { user_id: string; store_id: string }) => {
    let email: string | null = null;
    let stallName: string | null = null;
    try {
      const res = await admin.auth.admin.getUserById(order.user_id);
      email = res.data?.user?.email ?? null;
      const { data } = await admin.from("stores").select("name").eq("id", order.store_id).maybeSingle();
      stallName = (data as { name?: string | null } | null)?.name ?? null;
    } catch {
      /* the email just goes without a name */
    }
    return { email, stallName };
  };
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
      const { email, stallName } = await ownerOf(order);
      await emailDomainLive(order, email, stallName);
    },
    alertAdmin: async (kind, order) => {
      const { stallName } = await ownerOf(order);
      return emailAdminDomainAlert(kind, order, stallName);
    },
    remindOwner: async (order) => {
      const { email, stallName } = await ownerOf(order);
      return emailDomainRenewalReminder(order, email, stallName);
    },
  };
}
