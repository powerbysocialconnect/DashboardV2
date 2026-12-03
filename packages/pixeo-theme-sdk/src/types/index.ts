/**
 * PixeoCommerce V2 Theme SDK - Core & Headless Client Types
 */

export interface ThemeContract {
  id: string;
  name: string;
  version: string;
  settings: Record<string, any>;
}

export type SectionInputType =
  | 'text'
  | 'textarea'
  | 'image'
  | 'product'
  | 'collection'
  | 'color'
  | 'select'
  | 'checkbox'
  | 'number'
  | 'link';

export interface SectionInput {
  id: string;
  type: SectionInputType;
  label: string;
  default?: any;
  options?: { label: string; value: string }[];
}

export interface SectionSchema {
  name: string;
  settings: SectionInput[];
  blocks?: {
    name: string;
    type: string;
    limit?: number;
    settings: SectionInput[];
  }[];
  presets?: {
    name: string;
    settings: Record<string, any>;
  }[];
}

export interface ProductVariant {
  id: string;
  sku?: string | null;
  price: number;
  compare_at_price?: number | null;
  stock: number;
  image_url?: string | null;
  active?: boolean;
  is_default?: boolean;
  option_values?: Record<string, string>;
  option_value_ids?: string[];
}

export interface ProductData {
  id: string;
  name: string;
  description: string;
  price: number;
  compare_at_price?: number;
  images: string[];
  variants: ProductVariant[];
  stock: number;
}

export interface CartItem {
  id: string;
  product_id: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  variant_id?: string;
}

export interface CartState {
  items: CartItem[];
  subtotal: number;
  itemCount: number;
}

export interface HeadlessApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: unknown;
    hint?: unknown;
  };
}

export interface HeadlessStore {
  id: string;
  name: string;
  subdomain: string;
  description: string | null;
  logo_url: string | null;
  currency: string | null;
  branding: Record<string, unknown> | null;
  status: string;
}

export interface HeadlessStoreResponse {
  store: HeadlessStore;
  themeConfig: Record<string, unknown> | null;
}

export interface HeadlessOptionValue {
  id: string;
  value: string;
}

export interface HeadlessOptionGroup {
  id: string;
  name: string;
  position: number;
  product_option_values: HeadlessOptionValue[];
}

export interface HeadlessProductVariant {
  id: string;
  sku: string | null;
  price: number;
  compare_at_price: number | null;
  stock: number;
  image_url: string | null;
  is_default: boolean;
  option_values: Record<string, string>;
  option_value_ids?: string[];
}

export interface HeadlessCategoryRef {
  id: string;
  name: string;
}

export interface HeadlessProductSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  image_urls: string[] | null;
  primary_image: string | null;
  stock: number;
  active: boolean;
  has_variants: boolean;
  in_stock: boolean;
  price_min: number;
  price_max: number;
  variant_count: number;
  categories: HeadlessCategoryRef[];
  variants?: Omit<HeadlessProductVariant, 'option_value_ids'>[];
}

export interface HeadlessProductsResponse {
  products: HeadlessProductSummary[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface HeadlessProductDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  image_urls: string[] | null;
  stock: number;
  active: boolean;
  has_variants: boolean;
  in_stock: boolean;
  price_min: number;
  price_max: number;
  product_option_groups: HeadlessOptionGroup[];
  product_variants: HeadlessProductVariant[];
  default_variant_id: string | null;
}

export interface HeadlessProductResponse {
  product: HeadlessProductDetail;
}

export interface HeadlessCategory {
  id: string;
  store_id: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  image_url?: string | null;
}

export interface HeadlessCategoriesResponse {
  categories: HeadlessCategory[];
}

export interface HeadlessPage {
  id: string;
  title: string;
  slug: string;
  page_type: string;
  content_json: unknown;
  show_in_header: boolean;
  show_in_footer: boolean;
  nav_order: number | null;
  footer_order: number | null;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
}

export interface HeadlessMenuItem {
  id: string;
  title: string;
  slug: string;
  nav_order?: number | null;
  footer_order?: number | null;
}

export interface HeadlessPagesResponse {
  pages: HeadlessPage[];
  header_menu: HeadlessMenuItem[];
  footer_menu: HeadlessMenuItem[];
}

export interface HeadlessPageResponse {
  page: HeadlessPage;
}

export interface HeadlessShippingMethod {
  id: string;
  store_id: string;
  name: string;
  description?: string | null;
  rate: number;
  active: boolean;
  estimated_days?: string | null;
}

export interface HeadlessShippingMethodsResponse {
  shippingMethods: HeadlessShippingMethod[];
}

export interface HeadlessDiscountValidationResponse {
  valid: boolean;
  discount?: {
    id: string;
    code: string;
    type: string;
    value: number;
    min_order_amount: number | null;
  };
  error?: {
    code: string;
    message: string;
  };
}

export interface HeadlessCheckoutItem {
  productId: string;
  variantId?: string | null;
  quantity?: number;
}

export interface HeadlessCheckoutPayload {
  items: HeadlessCheckoutItem[];
  success_url?: string;
  cancel_url?: string;
  discount_code?: string | null;
  customer_details?: {
    email?: string;
    firstName?: string;
    lastName?: string;
    address?: string;
  };
  shipping_rate_id?: string | null;
}

export interface HeadlessCheckoutResponse {
  url: string;
}

export interface GetProductsParams {
  categoryId?: string;
  q?: string;
  sort?: 'latest' | 'oldest' | 'price_asc' | 'price_desc';
  page?: number;
  limit?: number;
  includeVariants?: boolean;
}
