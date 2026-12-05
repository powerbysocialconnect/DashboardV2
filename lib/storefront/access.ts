export const ACCESS_COOKIE = "__pxc_store";

export type AccessMode = "public" | "password";

export async function hashStorefrontPassword(_pw: string): Promise<string> {
  throw new Error("Not implemented");
}

export async function verifyStorefrontPassword(
  _hash: string,
  _pw: string
): Promise<boolean> {
  throw new Error("Not implemented");
}

export function validateNewStorefrontPassword(_pw: string): string | null {
  throw new Error("Not implemented");
}

export function generateStorefrontPassword(): string {
  throw new Error("Not implemented");
}

export async function signAccessToken(_i: {
  storeId: string;
  version: number;
  ttlSeconds: number;
  now?: number;
}): Promise<string> {
  throw new Error("Not implemented");
}

export async function verifyAccessToken(
  _token: string | undefined,
  _i: { storeId: string; version: number; now?: number }
): Promise<boolean> {
  throw new Error("Not implemented");
}

export function accessCookieHeader(_token: string, _maxAge: number): string {
  throw new Error("Not implemented");
}

export async function hashIp(_ip: string): Promise<string> {
  throw new Error("Not implemented");
}
