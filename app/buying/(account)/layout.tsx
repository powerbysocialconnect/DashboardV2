import { cookies } from "next/headers";
import { BuyerFrame } from "@/components/stalls/buyer/BuyerFrame";
import { BUYER_THEME_KEY, parseBuyerTheme } from "@/components/stalls/buyer/buyerTheme";
import { createAdminClient } from "@/lib/supabase/server";
import { ownsStall, sessionBuyer } from "@/lib/stalls/buyer";

export const dynamic = "force-dynamic";

/** Frame for the account pages. Each page does its own sign-in check. */
export default async function BuyingAccountLayout({ children }: { children: React.ReactNode }) {
  const [admin, cookieStore] = await Promise.all([createAdminClient(), cookies()]);
  const buyer = await sessionBuyer(admin);
  const seller = buyer ? await ownsStall(admin, buyer.userId) : false;
  const initialTheme = parseBuyerTheme(cookieStore.get(BUYER_THEME_KEY)?.value);

  return (
    <BuyerFrame seller={seller} initialTheme={initialTheme}>
      {children}
    </BuyerFrame>
  );
}
