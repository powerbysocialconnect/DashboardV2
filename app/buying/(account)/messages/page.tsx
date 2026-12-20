import { Inbox } from "@/components/stalls/buyer/Inbox";
import { requireBuyer } from "@/lib/stalls/buyer";

export const dynamic = "force-dynamic";

export default async function BuyingMessagesPage() {
  const { admin, buyer } = await requireBuyer("/buying/messages");
  return (
    <div className="pc-buy-messages">
      <h1>Messages</h1>
      <p className="pc-buy-lede">Conversations with sellers across stalls.</p>
      <Inbox admin={admin} userId={buyer.userId} />
    </div>
  );
}
