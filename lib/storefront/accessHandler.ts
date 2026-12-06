import {
  type AccessMode,
  generateStorefrontPassword,
  hashStorefrontPassword,
  validateNewStorefrontPassword,
} from "./access";

export interface AccessStoreRecord {
  id: string;
  owner_id: string;
  subdomain: string;
  access_mode: string | null;
  storefront_password_hash: string | null;
  storefront_password_version: number | null;
  storefront_page: Record<string, unknown> | null;
  current_plan_name?: string | null;
  billing_status?: string | null;
  grace_ends_at?: string | null;
}

export interface AccessHandlerDeps {
  getAuthenticatedUserId: () => Promise<string | null>;
  findStoreById: (storeId: string) => Promise<AccessStoreRecord | null>;
  isAdminUser: (userId: string) => Promise<boolean>;
  getPublishingBlock: (store: AccessStoreRecord) => Promise<string | null>;
  revealGeneratedPassword?: (store: AccessStoreRecord) => string | null;
  updateStoreAccess: (
    storeId: string,
    patch: {
      access_mode: AccessMode;
      storefront_password_hash?: string;
      storefront_password_version: number;
      storefront_password_set_at?: string | null;
      storefront_page?: { headline?: string; message?: string };
      updated_at: string;
    }
  ) => Promise<{ error: string | null }>;
  clearHostCache: (subdomain: string) => void;
  logAction: (input: {
    store_id: string;
    action: string;
    details: Record<string, unknown>;
    performed_by: string;
  }) => Promise<void>;
  hashPassword?: (pw: string, storeId: string, generated: boolean) => Promise<string>;
}

function accessResponse(body: Record<string, unknown>, init?: ResponseInit) {
  return Response.json(body, { ...init, headers: { "Cache-Control": "no-store, private" } });
}

async function authorizeStore(storeId: string, deps: AccessHandlerDeps) {
  const userId = await deps.getAuthenticatedUserId();
  if (!userId) {
    return accessResponse({ error: "Unauthorized" }, { status: 401 });
  }

  const store = await deps.findStoreById(storeId);
  if (!store) {
    return accessResponse({ error: "Store not found" }, { status: 404 });
  }

  if (store.owner_id !== userId) {
    const isAdmin = await deps.isAdminUser(userId);
    if (!isAdmin) {
      return accessResponse({ error: "Forbidden" }, { status: 403 });
    }
  }

  return { store, userId, isOwner: store.owner_id === userId };
}

export async function handleAccessGet(request: Request, storeId: string, deps: AccessHandlerDeps) {
  const auth = await authorizeStore(storeId, deps);
  if (auth instanceof Response) return auth;
  const { store, isOwner } = auth;

  if (new URL(request.url).searchParams.get("reveal") === "1") {
    if (!isOwner) return accessResponse({ error: "Only the store owner can view the password." }, { status: 403 });
    const password = deps.revealGeneratedPassword?.(store);
    return password
      ? accessResponse({ password })
      : accessResponse({ error: "This password cannot be displayed. Generate or set a new one." }, { status: 404 });
  }

  try {
    return accessResponse({
      publishBlock: await deps.getPublishingBlock(store),
      hasPassword: Boolean(store.storefront_password_hash),
      canReveal: isOwner && Boolean(store.storefront_password_hash?.includes("~v1~")),
    });
  } catch {
    return accessResponse({ error: "Could not check publishing eligibility. Try again." }, { status: 503 });
  }
}

export async function handleAccessPatch(request: Request, storeId: string, deps: AccessHandlerDeps): Promise<Response> {
  const auth = await authorizeStore(storeId, deps);
  if (auth instanceof Response) return auth;
  const { store, userId } = auth;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return accessResponse({ error: "Invalid request body" }, { status: 400 });
  }

  const mode = body.mode as AccessMode;
  if (mode !== "public" && mode !== "password") {
    return accessResponse({ error: "Invalid mode" }, { status: 400 });
  }

  const nextVersion = (store.storefront_password_version ?? 0) + 1;
  const nowIso = new Date().toISOString();

  const currentPage =
    store.storefront_page && typeof store.storefront_page === "object"
      ? (store.storefront_page as { headline?: string; message?: string })
      : {};
  const nextPage: { headline?: string; message?: string } = { ...currentPage };
  if (typeof body.headline === "string") {
    nextPage.headline = body.headline.trim().slice(0, 120);
  }
  if (typeof body.message === "string") {
    nextPage.message = body.message.trim().slice(0, 500);
  }

  if (mode === "public") {
    let block: string | null;
    try {
      block = await deps.getPublishingBlock(store);
    } catch {
      return accessResponse({ error: "Could not check publishing eligibility. Try again." }, { status: 503 });
    }
    if (block) return accessResponse({ error: block }, { status: 403 });

    const { error } = await deps.updateStoreAccess(storeId, {
      access_mode: "public",
      storefront_password_version: nextVersion,
      storefront_page: nextPage,
      updated_at: nowIso,
    });
    if (error) {
      return accessResponse({ error }, { status: 500 });
    }

    deps.clearHostCache(store.subdomain);
    await deps.logAction({
      store_id: storeId,
      action: "merchant_storefront_access_public",
      details: { mode: "public", version: nextVersion },
      performed_by: userId,
    });

    return accessResponse({ ok: true, mode: "public", version: nextVersion });
  }

  // mode === "password"
  let plainPassword: string | undefined;
  let generatedPassword: string | undefined;

  if (body.generate === true) {
    generatedPassword = generateStorefrontPassword();
    plainPassword = generatedPassword;
  } else if (typeof body.password === "string" && body.password.length > 0) {
    const validationError = validateNewStorefrontPassword(body.password);
    if (validationError) {
      return accessResponse({ error: validationError }, { status: 400 });
    }
    plainPassword = body.password;
  } else if (!store.storefront_password_hash) {
    return accessResponse(
      { error: "Password is required when enabling password protection" },
      { status: 400 }
    );
  }

  let passwordHash: string | undefined;
  if (plainPassword) {
    try {
      const hashFn = deps.hashPassword ?? hashStorefrontPassword;
      passwordHash = await hashFn(plainPassword, storeId, Boolean(generatedPassword));
    } catch {
      return accessResponse({ error: "Could not save the storefront password. Try again." }, { status: 503 });
    }
  }

  const { error } = await deps.updateStoreAccess(storeId, {
    access_mode: "password",
    storefront_password_hash: passwordHash,
    storefront_password_version: nextVersion,
    storefront_password_set_at: plainPassword ? nowIso : undefined,
    storefront_page: nextPage,
    updated_at: nowIso,
  });

  if (error) {
    return accessResponse({ error }, { status: 500 });
  }

  deps.clearHostCache(store.subdomain);
  await deps.logAction({
    store_id: storeId,
    action: "merchant_storefront_access_password",
    details: {
      mode: "password",
      version: nextVersion,
      passwordRotated: Boolean(plainPassword),
      generated: Boolean(generatedPassword),
    },
    performed_by: userId,
  });

  return accessResponse({
    ok: true,
    mode: "password",
    version: nextVersion,
    ...(generatedPassword ? { generatedPassword } : {}),
  });
}
