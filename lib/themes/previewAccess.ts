export type PreviewAccess = {
  allowed: boolean;
  isAdmin: boolean;
};

export function isShowcaseOnlyRequest(sp: Record<string, string | string[] | undefined>): boolean {
  const storeSubdomain =
    typeof sp.store === "string" ? sp.store.trim().toLowerCase() : "";
  return sp.showcase === "1" && !storeSubdomain;
}

export function decodeBase64Json(raw?: string): Record<string, unknown> {
  if (!raw) return {};
  try {
    const json = Buffer.from(raw, "base64").toString("utf8");
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function sanitizePreviewParams(
  access: PreviewAccess,
  sp: Record<string, string | string[] | undefined>
) {
  if (!access.isAdmin) {
    return {
      productCount: 12,
      categoryCount: 4,
      currency: "GBP",
      showLogo: false,
      page: "home",
      tokenOverrides: {} as Record<string, unknown>,
      urlSectionOverrides: {} as Record<string, unknown>,
      productId: undefined as string | undefined,
      isSiteModePreview: false,
    };
  }

  return {
    productCount: sp.products !== undefined ? Number(sp.products) : 12,
    categoryCount: sp.categories !== undefined ? Number(sp.categories) : 4,
    currency: typeof sp.currency === "string" && sp.currency ? sp.currency : "GBP",
    showLogo: sp.logo === "1",
    page: typeof sp.page === "string" && sp.page ? sp.page : "home",
    tokenOverrides: decodeBase64Json(typeof sp.tokens === "string" ? sp.tokens : undefined),
    urlSectionOverrides: decodeBase64Json(
      typeof sp.sections === "string" ? sp.sections : undefined
    ),
    productId: typeof sp.product === "string" ? sp.product : undefined,
    isSiteModePreview: sp.siteMode === "1",
  };
}
