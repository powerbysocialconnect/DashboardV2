/**
 * Signed private links. Server only: a buyer has no account, so the link is what proves who they are.
 *
 * Chat token: "<threadId>.<expiresAtSeconds>.<version>.<signature>". It dies after 90 days, and bumping a
 * thread's token_version revokes every link already sent. The secret is STALL_CHAT_SECRET and nothing else:
 * there is no fallback to another secret, so a missing value stops links instead of weakening them.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const CHAT_TOKEN_DAYS = 90;

function secret(): string {
  const value = process.env.STALL_CHAT_SECRET;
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

export function chatToken(threadId: string, version = 0, now = Date.now()) {
  const expires = Math.floor(now / 1000) + CHAT_TOKEN_DAYS * 86_400;
  const payload = `${threadId}.${expires}.${version}`;
  return `${payload}.${sign("stall-chat", payload)}`;
}

/** The thread and token version a valid, unexpired token names. Compare the version with the thread's. */
export function parseChatToken(token: unknown, now = Date.now()): { threadId: string; version: number } | null {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [id, expires, version, signature] = parts;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^\d{1,12}$/.test(expires) || !/^\d{1,6}$/.test(version)) return null;
  if (!matches(sign("stall-chat", `${id}.${expires}.${version}`), signature)) return null;
  if (Number(expires) * 1000 <= now) return null;
  return { threadId: id, version: Number(version) };
}

/** Signature and expiry only. Callers that hold the thread must also check its token_version. */
export const threadIdFromToken = (token: unknown, now = Date.now()) => parseChatToken(token, now)?.threadId ?? null;

export const unsubscribeToken = (email: string) => sign("stall-unsubscribe", email.toLowerCase());
export const isUnsubscribeToken = (email: string, token: string) => matches(unsubscribeToken(email), token);
