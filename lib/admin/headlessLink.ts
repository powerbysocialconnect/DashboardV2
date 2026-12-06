import { isPlatformDomainHost } from "@/lib/stores/routing";

export interface VercelDomainCandidate {
  name: string;
  verified?: boolean;
  redirect?: string | null;
}

export class HeadlessLinkError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "HeadlessLinkError";
    this.status = status;
    this.code = code;
  }
}

export function pickVercelProductionDomain(
  domains: VercelDomainCandidate[] | null | undefined
): string {
  if (!Array.isArray(domains) || domains.length === 0) return "";
  const match = domains.find((d) => {
    const name = typeof d?.name === "string" ? d.name.trim().toLowerCase() : "";
    if (!name || name.endsWith(".vercel.app")) return false;
    if (d.verified !== true) return false;
    if (d.redirect) return false;
    return true;
  });
  return match ? `https://${match.name.trim().toLowerCase()}` : "";
}

export function normalizeHeadlessUrl(
  rawUrl: string,
  options?: { rootDomain?: string; dashboardHost?: string }
): string {
  const trimmed = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!trimmed) {
    throw new HeadlessLinkError("Live address is required.", 400, "invalid_url");
  }

  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new HeadlessLinkError("Enter a valid website address.", 400, "invalid_url");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new HeadlessLinkError("Only https:// addresses are supported.", 400, "invalid_url");
  }

  const hostname = parsed.hostname.toLowerCase();
  const port = parsed.port;
  const isIpLiteral =
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) ||
    hostname.includes(":") ||
    hostname.startsWith("[");
  if (
    !hostname ||
    isIpLiteral ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    (port && port !== "443")
  ) {
    throw new HeadlessLinkError(
      "Enter a valid public domain name on port 443.",
      400,
      "invalid_url"
    );
  }

  const rootDomain = (
    options?.rootDomain ||
    process.env.NEXT_PUBLIC_ROOT_DOMAIN ||
    "pixeocommerce.com"
  )
    .split(":")[0]
    .toLowerCase();
  const dashboardHost = options?.dashboardHost?.split(":")[0].toLowerCase() || "";

  if (isPlatformDomainHost(hostname, rootDomain) || (dashboardHost && hostname === dashboardHost)) {
    throw new HeadlessLinkError(
      `Cannot link a ${rootDomain} or dashboard host as a custom storefront.`,
      400,
      "platform_domain"
    );
  }

  return `https://${hostname}`;
}

function isTlsError(err: unknown): boolean {
  const parts: string[] = [];
  let cur: unknown = err;
  for (let i = 0; i < 3 && cur && typeof cur === "object"; i++) {
    const rec = cur as Record<string, unknown>;
    if (typeof rec.code === "string") parts.push(rec.code);
    if (typeof rec.message === "string") parts.push(rec.message);
    cur = rec.cause;
  }
  const combined = parts.join(" ").toUpperCase();
  return (
    combined.includes("CERT_") ||
    combined.includes("ERR_TLS") ||
    combined.includes("SSL") ||
    combined.includes("TLS") ||
    combined.includes("UNABLE_TO_VERIFY") ||
    combined.includes("SELF_SIGNED") ||
    combined.includes("DEPTH_ZERO")
  );
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<{ status: number }>;

export async function checkHeadlessReachability(
  origin: string,
  fetchFn: FetchLike = fetch
): Promise<{ reachable: boolean; status?: number; error?: string }> {
  const attempt = async (method: "HEAD" | "GET") =>
    fetchFn(origin, {
      method,
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });

  try {
    let res = await attempt("HEAD");
    if (res.status === 405 || res.status === 501) {
      res = await attempt("GET");
    }
    if (res.status >= 500) {
      return {
        reachable: false,
        status: res.status,
        error: `Site returned HTTP ${res.status}.`,
      };
    }
    return { reachable: true, status: res.status };
  } catch (err) {
    if (isTlsError(err)) {
      return { reachable: false, error: "SSL not ready yet" };
    }
    return {
      reachable: false,
      error: err instanceof Error ? err.message : "Site is not reachable.",
    };
  }
}

export interface HeadlessLinkDeps {
  requireAdmin: () => Promise<{ userId: string }>;
  getStore: (storeId: string) => Promise<{ id: string } | null>;
  findStoreByUrl: (origin: string, excludeStoreId: string) => Promise<{ id: string } | null>;
  findStoreByProjectId?: (
    projectId: string,
    excludeStoreId: string
  ) => Promise<{ id: string } | null>;
  updateStore: (
    storeId: string,
    fields: {
      custom_storefront_url: string | null;
      hosted_vercel_project_id: string | null;
      hosted_site_paused_at?: string | null;
    }
  ) => Promise<void>;
  logAction: (input: {
    store_id: string;
    action: string;
    details: Record<string, unknown>;
    performed_by: string;
  }) => Promise<void>;
  checkReachability?: typeof checkHeadlessReachability;
  dashboardHost?: string;
}

export async function handlePutHeadlessLink(
  params: {
    storeId: string;
    url?: string | null;
    projectId?: string | null;
    unlink?: boolean;
  },
  deps: HeadlessLinkDeps
): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    const { userId } = await deps.requireAdmin();
    const store = await deps.getStore(params.storeId);
    if (!store) {
      return { status: 404, body: { error: "Store not found", code: "store_not_found" } };
    }

    if (params.unlink) {
      await deps.updateStore(params.storeId, {
        custom_storefront_url: null,
        hosted_vercel_project_id: null,
        hosted_site_paused_at: null,
      });
      try {
        await deps.logAction({
          store_id: params.storeId,
          action: "headless_unlinked",
          details: {},
          performed_by: userId,
        });
      } catch (logErr) {
        console.error("Failed to log headless_unlinked action:", logErr);
      }
      return {
        status: 200,
        body: {
          success: true,
          custom_storefront_url: null,
          hosted_vercel_project_id: null,
          hosted_site_paused_at: null,
        },
      };
    }

    const origin = normalizeHeadlessUrl(params.url ?? "", {
      dashboardHost: deps.dashboardHost,
    });
    const projectId = params.projectId?.trim() || null;

    const conflict = await deps.findStoreByUrl(origin, params.storeId);
    if (conflict) {
      return {
        status: 400,
        body: {
          error: "This storefront URL is already linked to another store.",
          code: "in_use",
        },
      };
    }

    if (projectId && deps.findStoreByProjectId) {
      const projectConflict = await deps.findStoreByProjectId(projectId, params.storeId);
      if (projectConflict) {
        return {
          status: 400,
          body: {
            error: "This Vercel project is already linked to another store.",
            code: "in_use",
          },
        };
      }
    }

    const check = await (deps.checkReachability ?? checkHeadlessReachability)(origin);
    if (!check.reachable) {
      return {
        status: 400,
        body: {
          error: check.error || "Site is not reachable.",
          code: "not_reachable",
        },
      };
    }

    await deps.updateStore(params.storeId, {
      custom_storefront_url: origin,
      hosted_vercel_project_id: projectId,
    });
    try {
      await deps.logAction({
        store_id: params.storeId,
        action: "headless_linked",
        details: { url: origin, projectId },
        performed_by: userId,
      });
    } catch (logErr) {
      console.error("Failed to log headless_linked action:", logErr);
    }

    return {
      status: 200,
      body: {
        success: true,
        custom_storefront_url: origin,
        hosted_vercel_project_id: projectId,
        reachable: true,
        httpStatus: check.status,
      },
    };
  } catch (err) {
    if (err instanceof HeadlessLinkError) {
      return { status: err.status, body: { error: err.message, code: err.code } };
    }
    const status =
      typeof (err as { status?: unknown })?.status === "number"
        ? ((err as { status: number }).status)
        : 500;
    const code =
      typeof (err as { code?: unknown })?.code === "string"
        ? ((err as { code: string }).code)
        : "internal_error";
    return {
      status,
      body: {
        error: err instanceof Error ? err.message : "Failed to update headless link.",
        code,
      },
    };
  }
}
