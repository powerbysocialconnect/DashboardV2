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
}

export interface AccessHandlerDeps {
  getAuthenticatedUserId: () => Promise<string | null>;
  findStoreById: (storeId: string) => Promise<AccessStoreRecord | null>;
  isAdminUser: (userId: string) => Promise<boolean>;
  updateStoreAccess: (
    storeId: string,
    patch: {
      access_mode: AccessMode;
      storefront_password_hash?: string | null;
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
  hashPassword?: (pw: string) => Promise<string>;
}

export async function handleAccessPatch(
  request: Request,
  storeId: string,
  deps: AccessHandlerDeps
): Promise<Response> {
  const userId = await deps.getAuthenticatedUserId();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = await deps.findStoreById(storeId);
  if (!store) {
    return Response.json({ error: "Store not found" }, { status: 404 });
  }

  if (store.owner_id !== userId) {
    const isAdmin = await deps.isAdminUser(userId);
    if (!isAdmin) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const mode = body.mode as AccessMode;
  if (mode !== "public" && mode !== "password") {
    return Response.json({ error: "Invalid mode" }, { status: 400 });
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
    const { error } = await deps.updateStoreAccess(storeId, {
      access_mode: "public",
      storefront_password_hash: null,
      storefront_password_version: nextVersion,
      storefront_password_set_at: null,
      storefront_page: nextPage,
      updated_at: nowIso,
    });
    if (error) {
      return Response.json({ error }, { status: 500 });
    }

    deps.clearHostCache(store.subdomain);
    await deps.logAction({
      store_id: storeId,
      action: "merchant_storefront_access_public",
      details: { mode: "public", version: nextVersion },
      performed_by: userId,
    });

    return Response.json({ ok: true, mode: "public", version: nextVersion });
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
      return Response.json({ error: validationError }, { status: 400 });
    }
    plainPassword = body.password;
  } else if (!store.storefront_password_hash) {
    return Response.json(
      { error: "Password is required when enabling password protection" },
      { status: 400 }
    );
  }

  const hashFn = deps.hashPassword ?? hashStorefrontPassword;
  const passwordHash = plainPassword
    ? await hashFn(plainPassword)
    : store.storefront_password_hash!;

  const { error } = await deps.updateStoreAccess(storeId, {
    access_mode: "password",
    storefront_password_hash: passwordHash,
    storefront_password_version: nextVersion,
    storefront_password_set_at: plainPassword ? nowIso : undefined,
    storefront_page: nextPage,
    updated_at: nowIso,
  });

  if (error) {
    return Response.json({ error }, { status: 500 });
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

  return Response.json({
    ok: true,
    mode: "password",
    version: nextVersion,
    ...(generatedPassword ? { generatedPassword } : {}),
  });
}
