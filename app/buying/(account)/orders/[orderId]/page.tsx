import Link from "next/link";
import { notFound } from "next/navigation";
import BuyerStallOrderClient from "@/app/stall-order/[orderId]/BuyerStallOrderClient";
import { isUuid } from "@/lib/products/handle";
import { requireBuyer } from "@/lib/stalls/buyer";

export const dynamic = "force-dynamic";

export default async function BuyingOrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!isUuid(orderId)) notFound();
  const { admin, buyer } = await requireBuyer(`/buying/orders/${orderId}`);
  const { data } = await admin
    .from("orders")
    .select("id")
    .eq("id", orderId)
    .eq("buyer_user_id", buyer.userId)
    .eq("is_stall_order", true)
    .maybeSingle();
  if (!data) notFound();

  // The order actions and downloads check the signed-in buyer on the server, so no token is needed.
  return (
    <>
      <Link href="/buying">Back to orders</Link>
      <BuyerStallOrderClient embedded />
    </>
  );
}
