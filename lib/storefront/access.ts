import { COMMON_PASSWORDS } from "./commonPasswords";

export const ACCESS_COOKIE = "__pxc_store";
export const ACCESS_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export type AccessMode = "public" | "password";

const PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";

const encoder = new TextEncoder();

function getAccessSecret(): string {
  const secret = process.env.STOREFRONT_ACCESS_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "STOREFRONT_ACCESS_SECRET is not configured (must be at least 16 characters)"
    );
  }
  return secret;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(str)) return null;
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function hashStorefrontPassword(pw: string): Promise<string> {
  const { hash } = await import("@node-rs/argon2");
  return hash(pw, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyStorefrontPassword(
  storedHash: string,
  pw: string
): Promise<boolean> {
  if (!storedHash || !pw) return false;
  try {
    const { verify } = await import("@node-rs/argon2");
    return await verify(storedHash.split("~", 1)[0], pw);
  } catch {
    return false;
  }
}

export function validateNewStorefrontPassword(pw: string): string | null {
  if (typeof pw !== "string" || pw.length < 10) {
    return "Password must be at least 10 characters long";
  }
  if (pw.length > 128) {
    return "Password must be 128 characters or fewer";
  }
  if (COMMON_PASSWORDS.has(pw.trim().toLowerCase())) {
    return "Password is too common. Choose a stronger password.";
  }
  return null;
}

export function generateStorefrontPassword(): string {
  const length = 12;
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += PASSWORD_ALPHABET[bytes[i] % PASSWORD_ALPHABET.length];
  }
  return out;
}

export async function signAccessToken(i: {
  storeId: string;
  version: number;
  ttlSeconds: number;
  now?: number;
}): Promise<string> {
  const secret = getAccessSecret();
  const nowSec = i.now ?? Math.floor(Date.now() / 1000);
  const expUnix = nowSec + Math.max(1, Math.floor(i.ttlSeconds));
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = toBase64Url(nonceBytes);

  const payload = `v1.${i.storeId}.${i.version}.${expUnix}.${nonce}`;
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  const sig = toBase64Url(new Uint8Array(sigBuf));
  return `${payload}.${sig}`;
}

export async function verifyAccessToken(
  token: string | undefined,
  i: { storeId: string; version: number; now?: number }
): Promise<boolean> {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 6) return false;

  const [prefix, tokStoreId, tokVersionStr, tokExpStr, nonce, sigB64] = parts;
  if (prefix !== "v1" || !tokStoreId || !nonce || !sigB64) return false;

  const sigBytes = fromBase64Url(sigB64);
  if (!sigBytes) return false;

  let secret: string;
  try {
    secret = getAccessSecret();
  } catch {
    return false;
  }

  const payload = `${prefix}.${tokStoreId}.${tokVersionStr}.${tokExpStr}.${nonce}`;
  const key = await importHmacKey(secret);
  const validSig = await crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes,
    encoder.encode(payload)
  );
  if (!validSig) return false;

  if (tokStoreId !== i.storeId) return false;

  const tokVersion = Number(tokVersionStr);
  if (!Number.isInteger(tokVersion) || tokVersion !== i.version) return false;

  const expUnix = Number(tokExpStr);
  const nowSec = i.now ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(expUnix) || expUnix <= nowSec) return false;

  return true;
}

export function accessCookieHeader(token: string, maxAge: number): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAge));
  return `${ACCESS_COOKIE}=${token}; Path=/; Max-Age=${safeMaxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearAccessCookieHeader(): string {
  return `${ACCESS_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

export async function hashIp(ip: string): Promise<string> {
  const secret = getAccessSecret();
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`${ip.trim()}:${secret}`)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
