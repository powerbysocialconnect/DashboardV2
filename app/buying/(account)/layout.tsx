import { BuyerFrame } from "@/components/stalls/buyer/BuyerFrame";
import { createAdminClient } from "@/lib/supabase/server";
import { ownsStall, sessionBuyer } from "@/lib/stalls/buyer";

export const dynamic = "force-dynamic";

/** Frame for the account pages. Each page does its own sign-in check. */
export default async function BuyingAccountLayout({ children }: { children: React.ReactNode }) {
  const admin = createAdminClient();
  const buyer = await sessionBuyer(admin);
  const seller = buyer ? await ownsStall(admin, buyer.userId) : false;

  return (
    <BuyerFrame name={buyer?.name ?? ""} seller={seller}>
      {children}
    </BuyerFrame>
  );
}
