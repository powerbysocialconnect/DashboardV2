import Link from "next/link";
import { notFound } from "next/navigation";
import BuyerStallOrderClient from "@/app/stall-order/[orderId]/BuyerStallOrderClient";
import { BuyIcon } from "@/components/stalls/buyer/BuyIcon";
import { isUuid } from "@/lib/products/handle";
import { requireBuyer } from "@/lib/stalls/buyer";

export const dynamic = "force-dynamic";

type Address = Partial<Record<"name" | "line1" | "line2" | "city" | "state" | "postal_code" | "country", string | null>>;

function addressLines(address: Address | null) {
  if (!address?.line1) return [];
  let country = address.country || "";
  try {
    country = new Intl.DisplayNames(["en-GB"], { type: "region" }).of(country) || country;
  } catch {
    // Not a country code: show it as it was saved.
  }
  return [address.name, address.line1, address.line2, address.city, address.state, address.postal_code, country].filter(
    (line): line is string => Boolean(line)
  );
}

export default async function BuyingOrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!isUuid(orderId)) notFound();
  const { admin, buyer } = await requireBuyer(`/buying/orders/${orderId}`);
  const { data } = await admin
    .from("orders")
    .select("id, store_id, address")
    .eq("id", orderId)
    .eq("buyer_user_id", buyer.userId)
    .eq("is_stall_order", true)
    .maybeSingle();
  if (!data) notFound();
  // The latest chat with this stall, if there is one, is where "Message seller" goes.
  const { data: thread } = await admin
    .from("stall_threads")
    .select("id")
    .eq("buyer_user_id", buyer.userId)
    .eq("store_id", data.store_id)
    .order("last_message_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // The order actions and downloads check the signed-in buyer on the server, so no token is needed.
  return (
    <>
      <Link href="/buying" className="pc-buy-back">
        <BuyIcon name="left" size={16} />
        Orders
      </Link>
      <BuyerStallOrderClient
        embedded
        address={addressLines(data.address as Address | null)}
        messageHref={thread ? `/buying/messages/${thread.id}` : undefined}
      />
    </>
  );
}
