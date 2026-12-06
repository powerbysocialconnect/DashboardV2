import { generateStorefrontPassword, validateNewStorefrontPassword, type AccessMode } from "./access";
import { isSameOriginRequest } from "./unlockHandler";

const auditActions = {
  set: "admin_storefront_password_set",
  generate: "admin_storefront_password_generated",
  lock: "admin_storefront_locked",
  unlock: "admin_storefront_unlocked",
  delete: "admin_storefront_password_deleted",
} as const;

export type AdminPasswordAction = keyof typeof auditActions;

export interface AdminAccessStore {
  id: string;
  subdomain: string;
  access_mode: AccessMode | null;
  storefront_password_version: number | null;
  storefront_password_set_at: string | null;
  updated_at: string | null;
  hasSecret: boolean;
  blocked: boolean;
}

interface StorePatch {
  access_mode: AccessMode | null;
  storefront_password_version: number | null;
  storefront_password_set_at?: string | null;
  updated_at: string | null;
}

export interface AdminAccessDeps {
  getAdminUserId(): Promise<{ userId: string } | { status: 401 | 403 }>;
  findStore(id: string): Promise<AdminAccessStore | null>;
  sealPassword(password: string, storeId: string): Promise<string>;
  upsertSecret(storeId: string, hash: string, now: string): Promise<{ error: string | null }>;
  deleteSecret(storeId: string): Promise<{ error: string | null }>;
  updateStoreIfVersion(storeId: string, expectedVersion: number | null, patch: StorePatch): Promise<{ error: string | null; stale: boolean }>;
  clearHostCache(subdomain: string): void;
  logAction(input: {
    store_id: string;
    action: (typeof auditActions)[AdminPasswordAction];
    details: { version: number; previousMode: AccessMode; nextMode: AccessMode };
    performed_by: string;
  }): Promise<void>;
}

const headers = { "Cache-Control": "no-store, private" };

function json(body: object, status = 200) {
  return Response.json(body, { status, headers });
}

function stale() {
  return json({ error: "Storefront access changed elsewhere.", code: "stale" }, 409);
}

async function authorise(storeId: string, deps: AdminAccessDeps) {
  const auth = await deps.getAdminUserId();
  if ("status" in auth) {
    return json({ error: auth.status === 401 ? "Sign in to continue." : "Administrator access required." }, auth.status);
  }
  try {
    const store = await deps.findStore(storeId);
    return store ? { ...auth, store } : json({ error: "Store not found." }, 404);
  } catch {
    return json({ error: "Could not load storefront password settings." }, 500);
  }
}

export async function handleAdminAccessGet(storeId: string, deps: AdminAccessDeps): Promise<Response> {
  const auth = await authorise(storeId, deps);
  if (auth instanceof Response) return auth;

  const { store } = auth;
  return json({
    mode: store.access_mode ?? "public",
    hasPassword: store.hasSecret,
    version: store.storefront_password_version ?? 0,
    passwordSetAt: store.storefront_password_set_at,
    blocked: store.blocked,
  });
}

export async function handleAdminAccessPatch(request: Request, storeId: string, deps: AdminAccessDeps): Promise<Response> {
  if (!isSameOriginRequest(request.headers, request.url)) {
    return json({ error: "Cross-origin requests are not allowed." }, 403);
  }

  const auth = await authorise(storeId, deps);
  if (auth instanceof Response) return auth;
  const { store, userId } = auth;

  const input = await request.json().catch(() => null);
  if (!input || typeof input.action !== "string" || !Object.hasOwn(auditActions, input.action)) {
    return json({ error: "Choose a valid storefront password action." }, 400);
  }
  const action = input.action as AdminPasswordAction;
  const previousMode = store.access_mode ?? "public";
  const currentVersion = store.storefront_password_version ?? 0;
  if (input.version !== undefined) {
    if (!Number.isSafeInteger(input.version) || input.version < 0) return json({ error: "Invalid storefront version." }, 400);
    if (input.version !== currentVersion) return stale();
  }
  if (action === "lock" && !store.hasSecret) {
    return json({ error: "Save a password before locking the store.", code: "no_password" }, 409);
  }
  if (action === "delete" && previousMode === "password") {
    return json({ error: "Unlock the store before deleting the password.", code: "locked" }, 409);
  }

  const replacing = action === "set" || action === "generate";
  const generatedPassword = action === "generate" ? generateStorefrontPassword() : undefined;
  const password = generatedPassword ?? (typeof input.password === "string" ? input.password : "");
  if (replacing) {
    const validation = validateNewStorefrontPassword(password);
    if (validation) return json({ error: validation }, 400);
  }

  let mode = previousMode;
  if (action === "unlock") mode = "public";
  if (action === "lock" || (replacing && input.lock === true)) mode = "password";

  const now = new Date().toISOString();
  const version = currentVersion + 1;
  const passwordSetAt = replacing ? now : action === "delete" ? null : store.storefront_password_set_at;
  const patch: StorePatch = { access_mode: mode, storefront_password_version: version, updated_at: now };
  if (replacing || action === "delete") patch.storefront_password_set_at = passwordSetAt;

  try {
    const hash = replacing ? await deps.sealPassword(password, storeId) : undefined;
    const previousPatch: StorePatch = {
      access_mode: store.access_mode,
      storefront_password_version: store.storefront_password_version,
      storefront_password_set_at: store.storefront_password_set_at,
      updated_at: store.updated_at,
    };

    const result = await deps.updateStoreIfVersion(storeId, store.storefront_password_version, patch);
    if (result.error) return json({ error: "Could not update storefront access." }, 500);
    if (result.stale) return stale();

    if (hash !== undefined) {
      const secret = await deps.upsertSecret(storeId, hash, now).catch(() => ({ error: "Secret write failed" }));
      if (secret.error) {
        try {
          const rollback = await deps.updateStoreIfVersion(storeId, version, previousPatch);
          if (rollback.error || rollback.stale) {
            return json({ error: "Could not save the password or restore storefront access. Refresh and check the current settings." }, 500);
          }
          return json({ error: "Could not save the storefront password." }, 500);
        } finally {
          deps.clearHostCache(store.subdomain);
        }
      }
    }
    deps.clearHostCache(store.subdomain);

    if (action === "delete") {
      const secret = await deps.deleteSecret(storeId);
      if (secret.error) return json({ error: "Could not delete the saved password. Refresh and try again." }, 500);
    }

    await deps.logAction({
      store_id: storeId,
      action: auditActions[action],
      details: { version, previousMode, nextMode: mode },
      performed_by: userId,
    });
  } catch {
    return json({ error: "Could not update the storefront password. Refresh and try again." }, 500);
  }

  return json({
    ok: true,
    mode,
    version,
    hasPassword: action !== "delete" && (replacing || store.hasSecret),
    passwordSetAt,
    blocked: store.blocked,
    ...(generatedPassword && { generatedPassword }),
  });
}
