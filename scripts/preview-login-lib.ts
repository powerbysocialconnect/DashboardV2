import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { sanitizeCallbackNextPath } from "../lib/auth/callbackNext";

export const LIVE_PROJECT_REF = "lsfyeemzwegsakcosmxa";
export const TEST_PROJECT_REF = "cxxejzrxeqydygwxpalz";
export const SUPER_USER_EMAIL = "super@pixeocommerce.local";
export const DEFAULT_PREVIEW_PORT = 3000;
export const DEFAULT_PREVIEW_TO = "/dashboard";

export interface PreviewLoginEnv {
  supabaseUrl: string;
  serviceRoleKey: string;
}

export interface PreviewLoginOptions {
  port: number;
  to: string;
}

export function validatePreviewSupabaseUrl(rawUrl: string | undefined): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed || trimmed.includes(LIVE_PROJECT_REF)) {
    throw new Error(
      `[preview:login] REFUSING TO RUN: Supabase URL must target ${TEST_PROJECT_REF} and never ${LIVE_PROJECT_REF}.`
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      `[preview:login] REFUSING TO RUN: Invalid NEXT_PUBLIC_SUPABASE_URL; must target ${TEST_PROJECT_REF}.`
    );
  }

  const expectedHost = `${TEST_PROJECT_REF}.supabase.co`;
  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== expectedHost) {
    throw new Error(
      `[preview:login] REFUSING TO RUN: Supabase URL host must be ${expectedHost} and never ${LIVE_PROJECT_REF}.`
    );
  }

  return parsed.origin;
}

export function loadPreviewLoginEnv(dashboardDir: string): PreviewLoginEnv {
  const envPath = path.join(dashboardDir, ".env.preview.local");
  if (!existsSync(envPath)) {
    throw new Error(
      "[preview:login] Missing .env.preview.local. Copy .env.preview.local.example and fill in pixeocommerce-test keys."
    );
  }

  const previewEnv = dotenv.parse(readFileSync(envPath, "utf8"));
  const supabaseUrl = validatePreviewSupabaseUrl(previewEnv.NEXT_PUBLIC_SUPABASE_URL);

  const serviceRoleKey = (previewEnv.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!serviceRoleKey) {
    throw new Error(
      "[preview:login] Missing SUPABASE_SERVICE_ROLE_KEY in .env.preview.local."
    );
  }

  for (const localEnvName of [".env.local", ".env"]) {
    const p = path.join(dashboardDir, localEnvName);
    if (existsSync(p) && readFileSync(p, "utf8").includes(LIVE_PROJECT_REF)) {
      throw new Error(
        `[preview:login] REFUSING TO RUN: ${localEnvName} references the live project (${LIVE_PROJECT_REF}).`
      );
    }
  }

  return { supabaseUrl, serviceRoleKey };
}

export function parsePreviewLoginArgs(argv: string[]): PreviewLoginOptions {
  let port = DEFAULT_PREVIEW_PORT;
  let to = DEFAULT_PREVIEW_TO;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port" || arg.startsWith("--port=")) {
      const raw = arg === "--port" ? argv[++i] : arg.slice("--port=".length);
      const parsed = Number(raw);
      if (!raw || !Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
        throw new Error(`[preview:login] Invalid --port value: ${raw ?? "(missing)"}.`);
      }
      port = parsed;
      continue;
    }

    if (arg === "--to" || arg.startsWith("--to=")) {
      const raw = arg === "--to" ? argv[++i] : arg.slice("--to=".length);
      const safe = sanitizeCallbackNextPath(raw);
      if (!safe) {
        throw new Error(
          `[preview:login] Invalid --to path: must be a relative path like /dashboard or /admin.`
        );
      }
      to = safe;
      continue;
    }

    if (arg === "--") {
      continue;
    }

    throw new Error(`[preview:login] Unknown argument: ${arg}`);
  }

  return { port, to };
}

export function buildLocalMagicLinkCallbackUrl(
  port: number,
  hashedToken: string,
  to: string
): string {
  const safeTo = sanitizeCallbackNextPath(to) ?? DEFAULT_PREVIEW_TO;
  const url = new URL(`http://localhost:${port}/auth/callback`);
  url.searchParams.set("token_hash", hashedToken);
  url.searchParams.set("type", "magiclink");
  url.searchParams.set("next", safeTo);
  return url.toString();
}
