/**
 * PixeoCommerce Stalls — DB-Backed Rate Limiter (checkout & buyer order token endpoints).
 */
import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

export async function checkStallRateLimit(
  admin: SupabaseClient,
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  try {
    const { data, error } = await admin.rpc("check_stall_rate_limit", {
      p_key: key.slice(0, 200),
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      // If the RPC is not yet deployed on a dev instance, fail open rather than breaking checkout.
      console.warn("[stall-rate-limit] RPC check failed:", error.message);
      return true;
    }
    return data === true;
  } catch {
    return true;
  }
}
