/**
 * Utilities for interacting with the Vercel Domains API (10s timeout, typed errors).
 */

const VERCEL_TIMEOUT_MS = 10_000;

export class VercelDomainError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "VERCEL_API_ERROR") {
    super(message);
    this.name = "VercelDomainError";
    this.status = status;
    this.code = code;
  }
}

export interface VercelVerificationChallenge {
  type: string;
  domain: string;
  value: string;
  reason?: string;
}

export interface VercelProjectDomain {
  name: string;
  apexName?: string;
  verified: boolean;
  verification?: VercelVerificationChallenge[];
  redirect?: string | null;
  redirectStatusCode?: 301 | 302 | 307 | 308 | null;
  createdAt?: number;
  updatedAt?: number;
}

export interface VercelDomainConfig {
  configuredBy?: "CNAME" | "A" | "http" | "dns-01" | null;
  acceptedChallenges?: string[];
  misconfigured: boolean;
}

function getVercelConfig() {
  const token = process.env.VERCEL_AUTH_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  const teamId = process.env.VERCEL_TEAM_ID;

  if (!token || !projectId) {
    throw new VercelDomainError(
      "Vercel domain credentials (VERCEL_AUTH_TOKEN / VERCEL_PROJECT_ID) are not configured.",
      500,
      "VERCEL_NOT_CONFIGURED"
    );
  }

  return {
    token,
    projectId,
    teamQuery: teamId ? `?teamId=${encodeURIComponent(teamId)}` : "",
  };
}

async function vercelFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token, teamQuery } = getVercelConfig();
  const sep = path.includes("?") && teamQuery ? "&" : "";
  const query = teamQuery ? (sep ? teamQuery.replace("?", "&") : teamQuery) : "";
  const url = `https://api.vercel.com${path}${query}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VERCEL_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      const code = data?.error?.code || "VERCEL_API_ERROR";
      const message = data?.error?.message || `Vercel API returned ${res.status}`;
      throw new VercelDomainError(message, res.status, code);
    }

    return data as T;
  } catch (err: any) {
    if (err instanceof VercelDomainError) throw err;
    if (err?.name === "AbortError") {
      throw new VercelDomainError("Vercel API request timed out after 10s.", 504, "VERCEL_TIMEOUT");
    }
    throw new VercelDomainError(err?.message || "Vercel API request failed.", 502, "VERCEL_NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

export async function addProjectDomain(
  domain: string,
  options?: { redirect?: string; redirectStatusCode?: 301 | 302 | 307 | 308 }
): Promise<VercelProjectDomain> {
  const { projectId } = getVercelConfig();
  try {
    return await vercelFetch<VercelProjectDomain>(`/v10/projects/${encodeURIComponent(projectId)}/domains`, {
      method: "POST",
      body: JSON.stringify({
        name: domain,
        ...(options?.redirect ? { redirect: options.redirect, redirectStatusCode: options.redirectStatusCode ?? 308 } : {}),
      }),
    });
  } catch (err) {
    if (err instanceof VercelDomainError && err.code === "domain_already_in_use") {
      // Domain may already exist on this project; fetch its current state.
      try {
        return await getProjectDomain(domain);
      } catch {
        throw err;
      }
    }
    throw err;
  }
}

export async function getProjectDomain(domain: string): Promise<VercelProjectDomain> {
  const { projectId } = getVercelConfig();
  return vercelFetch<VercelProjectDomain>(
    `/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(domain)}`,
    { method: "GET" }
  );
}

export async function verifyProjectDomain(domain: string): Promise<VercelProjectDomain> {
  const { projectId } = getVercelConfig();
  return vercelFetch<VercelProjectDomain>(
    `/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(domain)}/verify`,
    { method: "POST" }
  );
}

export async function getDomainConfig(domain: string): Promise<VercelDomainConfig> {
  return vercelFetch<VercelDomainConfig>(
    `/v6/domains/${encodeURIComponent(domain)}/config`,
    { method: "GET" }
  );
}

export async function removeProjectDomain(domain: string): Promise<void> {
  const { projectId } = getVercelConfig();
  try {
    await vercelFetch<unknown>(
      `/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(domain)}`,
      { method: "DELETE" }
    );
  } catch (err) {
    // Treat 404 (already removed on Vercel) as idempotent success
    if (err instanceof VercelDomainError && err.status === 404) {
      return;
    }
    throw err;
  }
}

/**
 * Backwards-compatible wrapper used by subdomain provisioning.
 */
export async function addDomainToVercel(domain: string) {
  try {
    const data = await addProjectDomain(domain);
    return { success: true, data };
  } catch (error: any) {
    console.error("Vercel Domain API Error:", error?.message || error);
    return { error: error?.message || "Failed to add domain to Vercel" };
  }
}
