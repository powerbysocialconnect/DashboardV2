/**
 * Local stand-in for B4a's isStallBlocked (same name and meaning). A stall that is closed, paused or has its
 * payouts frozen takes no new messages or offers; sellers can still read old chats. `stall_open` (the owner's
 * own open/closed switch) is NOT a block. When B4a merges, import it from there and delete this file.
 */
export function isStallBlocked(
  store:
    | {
        stall_closed_at?: string | null;
        stall_paused?: boolean | null;
        payouts_frozen?: boolean | null;
      }
    | null
    | undefined
): boolean {
  if (!store) return false;
  return Boolean(store.stall_closed_at) || Boolean(store.stall_paused) || Boolean(store.payouts_frozen);
}
