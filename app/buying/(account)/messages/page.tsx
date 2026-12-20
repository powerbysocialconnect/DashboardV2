import Link from "next/link";
import { requireBuyer } from "@/lib/stalls/buyer";
import { offerState, type OfferRow } from "@/lib/stalls/messageRules";
import { stallNames } from "../../stallNames";

export const dynamic = "force-dynamic";

type Note = { stall_thread_id: string; sender_role: string; message: string | null; is_read: boolean };

export default async function BuyingMessagesPage() {
  const { admin, buyer } = await requireBuyer("/buying/messages");
  const { data, error } = await admin
    .from("stall_threads")
    .select("id, store_id, item_title, last_message_at")
    .eq("buyer_user_id", buyer.userId)
    .order("last_message_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const threads = (data ?? []) as Array<{ id: string; store_id: string; item_title: string | null }>;
  const ids = threads.map((t) => t.id);
  const [stalls, notes, offers] = await Promise.all([
    stallNames(admin, threads.map((t) => t.store_id)),
    ids.length
      ? admin
          .from("project_notes")
          .select("stall_thread_id, sender_role, message, is_read, created_at")
          .in("stall_thread_id", ids)
          .order("created_at", { ascending: false })
          .limit(1000)
      : null,
    ids.length ? admin.from("stall_offers").select("*").in("thread_id", ids).eq("status", "pending") : null,
  ]);
  if (notes?.error) throw notes.error;
  if (offers?.error) throw offers.error;

  return (
    <>
      <h1 style={{ margin: 0 }}>Messages</h1>
      {threads.length === 0 ? (
        <section className="pc-sd-card">
          <p style={{ margin: 0 }}>No chats yet. Messages and offers you send to any stall show here.</p>
        </section>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
          {threads.map((thread) => {
            const own = ((notes?.data ?? []) as Note[]).filter((n) => n.stall_thread_id === thread.id);
            const unread = own.filter((n) => n.sender_role === "seller" && !n.is_read).length;
            const offer = ((offers?.data ?? []) as OfferRow[]).find(
              (o) => o.thread_id === thread.id && offerState(o) === "pending"
            );
            return (
              <li key={thread.id} className="pc-sd-card">
                <Link href={`/buying/messages/${thread.id}`} style={{ display: "grid", gap: 4, color: "inherit" }}>
                  <strong>{stalls.get(thread.store_id)?.name || "Stall"}</strong>
                  {thread.item_title ? <span>{thread.item_title}</span> : null}
                  <span className="pc-sd-hint">{own[0]?.message || (offer ? "Offer" : "")}</span>
                  {offer ? (
                    <span className="pc-sd-hint">
                      {offer.made_by === "seller" ? "Counter offer for you to answer" : "Your offer is waiting"}
                    </span>
                  ) : null}
                  {unread ? <strong>{unread} unread</strong> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
