import type { Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyIcon } from "@/components/stalls/buyer/BuyIcon";
import { BuyingChat } from "@/components/stalls/buyer/BuyingChat";
import { Inbox } from "@/components/stalls/buyer/Inbox";
import { requireBuyer } from "@/lib/stalls/buyer";
import { chatToken } from "@/lib/stalls/chatToken";
import { loadThread } from "@/lib/stalls/messaging";

export const viewport: Viewport = { width: "device-width", initialScale: 1, interactiveWidget: "resizes-content" };
export const dynamic = "force-dynamic";

/** The same chat as the emailed private link, opened from the account after an ownership check. */
export default async function BuyingChatPage({ params }: { params: Promise<{ threadId: string }> }) {
  const { threadId } = await params;
  const { admin, buyer } = await requireBuyer(`/buying/messages/${threadId}`);
  const thread = await loadThread(admin, threadId);
  if (!thread || thread.buyer_user_id !== buyer.userId) notFound();

  return (
    <div className="pc-buy-messages is-chat">
      <Link href="/buying/messages" className="pc-buy-back">
        <BuyIcon name="left" size={16} />
        Inbox
      </Link>
      <h1>Messages</h1>
      <p className="pc-buy-lede">Conversations with sellers across stalls.</p>
      <div className="pc-buy-split">
        <Inbox admin={admin} userId={buyer.userId} activeId={thread.id} />
        <BuyingChat key={thread.id} threadId={thread.id} token={chatToken(thread.id, thread.token_version)} />
      </div>
    </div>
  );
}
