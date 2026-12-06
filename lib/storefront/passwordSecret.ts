import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { hashStorefrontPassword } from "./access";

export async function hashAndSealStorefrontPassword(password: string, storeId: string, secret: string) {
  return sealGeneratedPassword(await hashStorefrontPassword(password), password, storeId, secret);
}

const purpose = "pixeocommerce/storefront-generated-password/v1";

function deriveKey(secret: string) {
  if (secret.length < 32) throw new Error("Storefront password encryption key is unavailable.");
  return Buffer.from(hkdfSync("sha256", secret, "", purpose, 32));
}

export function sealGeneratedPassword(hash: string, password: string, storeId: string, secret: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret), nonce);
  cipher.setAAD(Buffer.from(storeId));
  const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return [hash, "v1", nonce.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join("~");
}

export function unsealGeneratedPassword(record: string, storeId: string, secret: string): string | null {
  const parts = record.split("~");
  if (parts.length !== 5 || parts[1] !== "v1") return null;
  try {
    const iv = Buffer.from(parts[2], "base64url");
    const tag = Buffer.from(parts[3], "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(secret), iv, { authTagLength: 16 });
    decipher.setAAD(Buffer.from(storeId));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(parts[4], "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
