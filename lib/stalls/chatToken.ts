/** Signed private links. Server only: a buyer has no account, so the link is what proves who they are. */
import { createHmac, timingSafeEqual } from "node:crypto";

function secret(): string {
  const value = process.env.STALL_CHAT_SECRET || process.env.STOREFRONT_ACCESS_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!value || value.length < 16) throw new Error("STALL_CHAT_SECRET is not configured");
  return value;
}

const sign = (scope: string, value: string) =>
  createHmac("sha256", secret()).update(`${scope}:${value}`).digest("base64url");

function matches(expected: string, given: string) {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** "<threadId>.<signature>", safe to put in a web address. */
export const chatToken = (threadId: string) => `${threadId}.${sign("stall-chat", threadId)}`;

export function threadIdFromToken(token: unknown): string | null {
  if (typeof token !== "string") return null;
  const [id, signature, extra] = token.split(".");
  if (!id || !signature || extra !== undefined || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  return matches(sign("stall-chat", id), signature) ? id : null;
}

export const unsubscribeToken = (email: string) => sign("stall-unsubscribe", email.toLowerCase());
export const isUnsubscribeToken = (email: string, token: string) => matches(unsubscribeToken(email), token);
