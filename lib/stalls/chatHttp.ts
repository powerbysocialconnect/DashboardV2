/** Shared by the stall chat API routes. */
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

const hits = new Map<string, number[]>();

/** A first, per-server brake on one address. The per-buyer limits are counted in the database. */
export function ipLimited(request: NextRequest, scope: string, max = 8, windowMs = 60_000): boolean {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (!ip) return false;
  const now = Date.now();
  const key = `${scope}:${ip}`;
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}

export async function readBody(request: NextRequest): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}
