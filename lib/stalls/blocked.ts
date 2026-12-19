/**
 * Local stand-in for B4a's isStallBlocked (feat/stalls-b4a-admin, lib/stalls/moderation.ts), same name and
 * shape. True when an admin has closed or paused a stall: it then takes no new messages or offers, and
 * sellers can still read old chats. `stall_open` is the seller's own switch and `payouts_frozen` only stops
 * payouts, so neither blocks. When B4a merges, import it from there and delete this file.
 */
export function isStallBlocked(
  store:
    | {
        stall_closed_at?: string | null;
        stall_paused?: boolean | null;
      }
    | null
    | undefined
): boolean {
  if (!store) return false;
  return Boolean(store.stall_closed_at) || Boolean(store.stall_paused);
}
