import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { stallNames } from "@/app/buying/stallNames";
import { offerState, type OfferRow } from "@/lib/stalls/messageRules";
import { loadChatItems, type ChatItem } from "@/lib/stalls/messaging";
import { BuyIcon, ItemPhoto } from "./BuyIcon";
import { ShortTime } from "./ShortTime";

type Note = { stall_thread_id: string; sender_role: string; message: string | null; is_read: boolean };
type Thread = { id: string; store_id: string; product_id: string | null; item_title: string | null; last_message_at: string };

/** The signed-in buyer's chats. `activeId` is the one open beside it on wide screens. */
export async function Inbox({ admin, userId, activeId }: { admin: SupabaseClient; userId: string; activeId?: string }) {
  const { data, error } = await admin
    .from("stall_threads")
    .select("id, store_id, product_id, item_title, last_message_at")
    .eq("buyer_user_id", userId)
    .order("last_message_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const threads = (data ?? []) as Thread[];
  if (threads.length === 0) {
    return (
      <section className="pc-buy-msg-empty">
        <BuyIcon name="chat" size={44} />
        <h2>No messages yet</h2>
        <p>Stall chats and offers appear here. To reach a store, use Contact store on your order.</p>
        <Link href="/buying" className="pc-buy-btn is-primary">
          Go to orders
        </Link>
      </section>
    );
  }

  const ids = threads.map((t) => t.id);
  const byStall = new Map<string, string[]>();
  for (const t of threads) {
    if (t.product_id) byStall.set(t.store_id, [...(byStall.get(t.store_id) ?? []), t.product_id]);
  }
  const [stalls, notes, offers, itemMaps] = await Promise.all([
    stallNames(admin, threads.map((t) => t.store_id)),
    admin
      .from("project_notes")
      .select("stall_thread_id, sender_role, message, is_read, created_at")
      .in("stall_thread_id", ids)
      .order("created_at", { ascending: false })
      .limit(1000),
    admin.from("stall_offers").select("*").in("thread_id", ids).eq("status", "pending"),
    Promise.all([...byStall].map(([storeId, items]) => loadChatItems(admin, storeId, items))),
  ]);
  if (notes.error) throw notes.error;
  if (offers.error) throw offers.error;
  const items = new Map<string, ChatItem>(itemMaps.flatMap((map) => [...map]));

  return (
    <ul className="pc-buy-inbox">
      {threads.map((thread) => {
        const own = ((notes.data ?? []) as Note[]).filter((n) => n.stall_thread_id === thread.id);
        const unread = thread.id !== activeId && own.some((n) => n.sender_role === "seller" && !n.is_read);
        const offer = ((offers.data ?? []) as OfferRow[]).find(
          (o) => o.thread_id === thread.id && offerState(o) === "pending"
        );
        const last =
          offer?.made_by === "seller"
            ? "New price for you to answer"
            : own[0]?.message || (offer ? "Your offer is waiting" : "");
        return (
          <li
            key={thread.id}
            className={`${unread ? "is-unread" : ""}${thread.id === activeId ? " is-open" : ""}`}
          >
            <ItemPhoto src={thread.product_id ? items.get(thread.product_id)?.image : null} size={58} />
            <div className="pc-buy-inbox-text">
              <div className="pc-buy-inbox-top">
                <Link
                  href={`/buying/messages/${thread.id}`}
                  className="pc-buy-cover"
                  aria-current={thread.id === activeId ? "page" : undefined}
                >
                  {stalls.get(thread.store_id)?.name || "Stall"}
                </Link>
                <ShortTime iso={thread.last_message_at} />
              </div>
              {thread.item_title ? <strong>{thread.item_title}</strong> : null}
              <div className="pc-buy-inbox-last">
                <span>{last}</span>
                {unread ? (
                  <span className="pc-buy-dot">
                    <span className="pc-buy-sr">Unread</span>
                  </span>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
