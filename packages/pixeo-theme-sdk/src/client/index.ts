import type {
  GetProductsParams,
  HeadlessCategoriesResponse,
  HeadlessCheckoutPayload,
  HeadlessCheckoutResponse,
  HeadlessDiscountValidationResponse,
  HeadlessPageResponse,
  HeadlessPagesResponse,
  HeadlessProductResponse,
  HeadlessProductsResponse,
  HeadlessShippingMethodsResponse,
  HeadlessStoreResponse,
} from '../types';

export interface PixeoClientConfig {
  apiUrl: string;
  storeId: string;
  fetch?: typeof fetch;
}

export class PixeoClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = 'PixeoClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function createPixeoClient(config: PixeoClientConfig) {
  const baseUrl = config.apiUrl.replace(/\/+$/, '');
  const storeBase = `${baseUrl}/api/headless/stores/${encodeURIComponent(config.storeId)}`;
  const fetchImpl = config.fetch ?? globalThis.fetch;

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetchImpl(`${storeBase}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      const errObj = data?.error;
      throw new PixeoClientError(
        errObj?.message || (typeof data?.error === 'string' ? data.error : `Request failed with ${res.status}`),
        res.status,
        errObj?.code || 'HTTP_ERROR',
        errObj?.details
      );
    }

    return data as T;
  }

  return {
    getStore(): Promise<HeadlessStoreResponse> {
      return request<HeadlessStoreResponse>('');
    },

    getProducts(params: GetProductsParams = {}): Promise<HeadlessProductsResponse> {
      const sp = new URLSearchParams();
      if (params.categoryId) sp.set('category_id', params.categoryId);
      if (params.q) sp.set('q', params.q);
      if (params.sort) sp.set('sort', params.sort);
      if (params.page !== undefined) sp.set('page', String(params.page));
      if (params.limit !== undefined) sp.set('limit', String(params.limit));
      if (params.includeVariants) sp.set('include', 'variants');
      const qs = sp.toString();
      return request<HeadlessProductsResponse>(`/products${qs ? `?${qs}` : ''}`);
    },

    getProduct(productIdOrSlug: string): Promise<HeadlessProductResponse> {
      return request<HeadlessProductResponse>(`/products/${encodeURIComponent(productIdOrSlug)}`);
    },

    getCategories(): Promise<HeadlessCategoriesResponse> {
      return request<HeadlessCategoriesResponse>('/categories');
    },

    getPages(): Promise<HeadlessPagesResponse> {
      return request<HeadlessPagesResponse>('/pages');
    },

    getPage(slug: string): Promise<HeadlessPageResponse> {
      return request<HeadlessPageResponse>(`/pages?slug=${encodeURIComponent(slug)}`);
    },

    getShippingMethods(): Promise<HeadlessShippingMethodsResponse> {
      return request<HeadlessShippingMethodsResponse>('/shipping-methods');
    },

    validateDiscount(code: string): Promise<HeadlessDiscountValidationResponse> {
      return request<HeadlessDiscountValidationResponse>(
        `/discounts/validate?code=${encodeURIComponent(code)}`
      );
    },

    createCheckout(payload: HeadlessCheckoutPayload): Promise<HeadlessCheckoutResponse> {
      return request<HeadlessCheckoutResponse>('/checkout', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  };
}
