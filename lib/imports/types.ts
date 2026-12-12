export type ImportSource = "shopify" | "woocommerce" | "wix" | "csv";
export type ImportMethod = "link" | "csv";
export type ImportDuplicateMode = "skip" | "update";
export type ImportJobStatus =
  | "checking"
  | "ready"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "undone";

export interface NormalizedImportOption {
  name: string;
  values: string[];
}

export interface NormalizedImportVariant {
  options: Record<string, string>;
  sku?: string | null;
  price: number;
  compareAtPrice?: number | null;
  salePrice?: number | null;
  stock: number;
  barcode?: string | null;
  weight?: number | null;
  imageUrl?: string | null;
  isDefault?: boolean;
}

export interface NormalizedImportProduct {
  /** Stable identifier from source (handle, SKU, or row key) for idempotency & dedup */
  externalKey: string;
  name: string;
  description: string;
  handle?: string | null;
  price: number;
  compareAtPrice?: number | null;
  salePrice?: number | null;
  sku?: string | null;
  barcode?: string | null;
  brand?: string | null;
  productType?: string | null;
  tags: string[];
  weight?: number | null;
  stock: number;
  trackInventory: boolean;
  /** External image URLs to be downloaded & re-hosted in store-images */
  imageUrls: string[];
  /** Category paths, e.g. ["Skincare > Serums", "New In"] */
  categories: string[];
  metaTitle?: string | null;
  metaDescription?: string | null;
  /** Old storefront paths to redirect to the new product (e.g. "/products/rose-serum") */
  oldPaths: string[];
  options: NormalizedImportOption[];
  variants: NormalizedImportVariant[];
  /** Source currency code if known (e.g. "USD", "GBP") */
  sourceCurrency?: string | null;
  /** Non-fatal warnings attached to this product */
  warnings?: string[];
}

export interface ParsedImportBundle {
  source: ImportSource;
  products: NormalizedImportProduct[];
  categories: Array<{ path: string; imageUrl?: string | null }>;
  warnings: string[];
  detectedHeaders?: string[];
  sourceCurrency?: string | null;
}

export interface GenericCsvColumnMapping {
  name?: string;
  price?: string;
  salePrice?: string;
  description?: string;
  category?: string;
  imageUrl?: string;
  size?: string;
  colour?: string;
  sku?: string;
  stock?: string;
}

export interface ImportPreviewCard {
  externalKey: string;
  name: string;
  price: number;
  imageUrl: string | null;
  category: string | null;
  variantCount: number;
}

export interface ImportFailedPhotoEntry {
  productName: string;
  count: number;
}

export interface ImportCheckSummary {
  importId: string;
  source: ImportSource;
  method: ImportMethod;
  storeCurrency?: string;
  productCount: number;
  categoryCount: number;
  imageCount: number;
  duplicateCount: number;
  planLimit: {
    maxProducts: number | null;
    currentProducts: number;
    remainingSlots: number | null;
    exceedsCap: boolean;
    message: string | null;
  };
  currencyWarning: string | null;
  warnings: string[];
  previewCards: ImportPreviewCard[];
  detectedHeaders?: string[];
}
