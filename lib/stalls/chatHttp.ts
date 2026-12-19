/** Shared by the stall chat API routes. */
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { ChatError } from "./messaging";

export const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const refuse = (error: string, status = 400) => reply({ error }, status);

export function chatFailure(err: unknown) {
  if (err instanceof ChatError) return refuse(err.message, err.status);
  console.error("[stall-chat] request failed", err instanceof Error ? err.message : (err as { code?: string })?.code);
  return refuse("Something went wrong. Please try again.", 500);
}

/** The address the platform saw, not one the caller typed: Vercel's own header first, then the last hop. */
export function clientIp(request: NextRequest): string | null {
  const direct = request.headers.get("x-real-ip") || request.headers.get("x-vercel-forwarded-for");
  if (direct) return direct.split(",")[0].trim().slice(0, 64) || null;
  const hops = request.headers.get("x-forwarded-for")?.split(",").map((h) => h.trim()).filter(Boolean);
  return hops?.length ? hops[hops.length - 1].slice(0, 64) : null;
}

/**
 * Counts a hit in the database (stall_rate_hit), so the limit holds across serverless instances and restarts.
 * True when the key is over its limit. If the database cannot be reached the request is refused in production (let through in dev) and the
 * failure is logged.
 */
export async function overLimit(admin: SupabaseClient, key: string, max: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await admin.rpc("stall_rate_hit", { p_key: key, p_window_seconds: windowSeconds, p_max: max });
  if (error) {
    console.error("[stall-chat] rate limit unavailable", error.code ?? "unknown");
    return process.env.NODE_ENV === "production";
  }
  return data === true;
}

/** One address, one minute window by default. */
export async function ipLimited(admin: SupabaseClient, request: NextRequest, scope: string, max = 8, windowSeconds = 60) {
  const ip = clientIp(request);
  if (!ip && process.env.NODE_ENV !== "production") return false;
  return overLimit(admin, `ip:${scope}:${digest(ip ?? "unknown")}`, max, windowSeconds);
}

/** Stored keys carry a hash, never a raw address or email. */
export const digest = (value: string) => createHash("sha256").update(value.toLowerCase()).digest("hex").slice(0, 24);

/** One email address, across every stall, per hour. */
export const emailLimited = (admin: SupabaseClient, email: string, max: number) =>
  overLimit(admin, `email:contact:${digest(email)}`, max, 3600);

/** A cap on everything one stall receives from strangers per hour, whoever they are. */
export const stallLimited = (admin: SupabaseClient, storeId: string, scope: string, max: number) =>
  overLimit(admin, `stall:${scope}:${storeId}`, max, 3600);

export async function readBody(request: NextRequest): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}
