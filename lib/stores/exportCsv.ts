export function escapeCsvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...dataLines].join("\r\n");
}

export interface ProductExportRow {
  id: string;
  name: string | null;
  description: string | null;
  price: number | null;
  stock: number | null;
  active: boolean | null;
  created_at: string | null;
}

export interface OrderExportRow {
  id: string;
  total: number | null;
  currency: string | null;
  status: string | null;
  fulfillment_status: string | null;
  created_at: string | null;
  address?: { name?: string | null; email?: string | null } | null;
  customers?:
    | { name?: string | null; email?: string | null }
    | Array<{ name?: string | null; email?: string | null }>
    | null;
}

export function buildProductsCsv(
  products: ProductExportRow[],
  fallbackCurrency = "GBP"
): string {
  return toCsv(
    ["id", "name", "description", "price", "currency", "stock", "active", "created_at"],
    products.map((p) => [
      p.id,
      p.name,
      p.description,
      p.price,
      fallbackCurrency,
      p.stock,
      p.active,
      p.created_at,
    ])
  );
}

export function buildOrdersCsv(
  orders: OrderExportRow[],
  fallbackCurrency = "GBP"
): string {
  return toCsv(
    [
      "id",
      "customer_email",
      "customer_name",
      "total",
      "currency",
      "status",
      "fulfillment_status",
      "created_at",
    ],
    orders.map((o) => {
      const cust = Array.isArray(o.customers) ? o.customers[0] : o.customers;
      const customerEmail = cust?.email ?? o.address?.email ?? "";
      const customerName = cust?.name ?? o.address?.name ?? "";
      return [
        o.id,
        customerEmail,
        customerName,
        o.total,
        o.currency || fallbackCurrency,
        o.status,
        o.fulfillment_status,
        o.created_at,
      ];
    })
  );
}
