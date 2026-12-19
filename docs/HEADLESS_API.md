# PixeoCommerce Headless Storefront API

Public read & checkout API for custom-built storefronts (Next.js, V0, Lovable, etc.) backed by a PixeoCommerce Shopi store.

## 1. Environment Variables

```env
NEXT_PUBLIC_PIXEO_API_URL=https://<shopi-domain>
NEXT_PUBLIC_PIXEO_STORE_ID=<store-uuid>
```

> **Server-side vs Browser fetches:** Fetch from your Next.js Server Components / Route Handlers whenever possible. Browser-side requests (`Origin` header) are only allowed from the store's configured `custom_storefront_url` (never `*`).

---

## 2. Typed SDK Client

The repo includes a typed client in `packages/pixeo-theme-sdk`:

```ts
import { createPixeoClient } from "@/packages/pixeo-theme-sdk/src";

const pixeo = createPixeoClient({
  apiUrl: process.env.NEXT_PUBLIC_PIXEO_API_URL!,
  storeId: process.env.NEXT_PUBLIC_PIXEO_STORE_ID!,
});

const { store } = await pixeo.getStore();
const { products } = await pixeo.getProducts({ includeVariants: true });
const { product } = await pixeo.getProduct("test-bodysuit");
const { pages, header_menu, footer_menu } = await pixeo.getPages();
```

---

## 3. Caching & CORS

- **Read routes** (`GET /`, `/products`, `/products/<id>`, `/categories`, `/pages`, `/shipping-methods`) return:
  `Cache-Control: s-maxage=60, stale-while-revalidate=300`
- **Checkout & discount validation** (`POST /checkout`, `GET|POST /discounts/validate`) return:
  `Cache-Control: no-store`
- **CORS:** `Access-Control-Allow-Origin` is echoed **only** when the request `Origin` matches the store's `custom_storefront_url`.

---

## 4. Endpoints

Base path: `/api/headless/stores/<storeId>`

### `GET /`
Returns store metadata, branding, currency, and theme configuration.

```json
{
  "store": {
    "id": "871453d9-5df2-42a1-9805-0fd51a736e39",
    "name": "Test Store",
    "subdomain": "test",
    "description": "...",
    "logo_url": "https://...",
    "currency": "GBP",
    "branding": {},
    "status": "live"
  },
  "themeConfig": { "...": "..." }
}
```

### `GET /products`
Lists `active` products for the store.

Query parameters:
- `category_id` (UUID)
- `q` (search string matching `name` or `description`)
- `sort` (`latest` | `oldest` | `price_asc` | `price_desc`)
- `page` (default `1`)
- `limit` (default `100`, max `100`)
- `include` (`variants` — includes `variants[]` with `option_values`, `stock`, `image_url`)

Example response:
```json
{
  "products": [
    {
      "id": "...",
      "name": "Test Bodysuit",
      "slug": "test-bodysuit",
      "description": "...",
      "price": 45,
      "compare_at_price": null,
      "image_urls": ["https://.../black.jpg", "https://.../brown.jpg"],
      "primary_image": "https://.../black.jpg",
      "stock": 0,
      "active": true,
      "has_variants": true,
      "in_stock": true,
      "price_min": 45,
      "price_max": 45,
      "variant_count": 2,
      "categories": [{ "id": "...", "name": "Bodysuits" }],
      "variants": [
        {
          "id": "...",
          "sku": "BODY-BLK",
          "price": 45,
          "compare_at_price": null,
          "stock": 5,
          "image_url": "https://.../black.jpg",
          "is_default": true,
          "option_values": { "Colour": "Black", "colour": "Black" }
        }
      ]
    }
  ],
  "pagination": { "total": 1, "page": 1, "limit": 100, "totalPages": 1 }
}
```

### `GET /products/<productId>`
Accepts either a product **UUID** or a **slug** (e.g. `test-bodysuit`), falling back to exact product name.

Returns `product_option_groups` (pruned to active variants, sorted by `position`) and `product_variants` with `option_values` (both original group name and lowercase key).

```json
{
  "product": {
    "id": "...",
    "name": "Test Bodysuit",
    "slug": "test-bodysuit",
    "price": 45,
    "has_variants": true,
    "in_stock": true,
    "price_min": 45,
    "price_max": 45,
    "default_variant_id": "...",
    "product_option_groups": [
      {
        "id": "...",
        "name": "Colour",
        "position": 0,
        "product_option_values": [
          { "id": "...", "value": "Black" },
          { "id": "...", "value": "Brown" }
        ]
      }
    ],
    "product_variants": [
      {
        "id": "...",
        "sku": "BODY-BLK",
        "price": 45,
        "compare_at_price": null,
        "stock": 5,
        "image_url": "https://.../black.jpg",
        "is_default": true,
        "option_values": { "Colour": "Black", "colour": "Black" },
        "option_value_ids": ["..."]
      }
    ]
  }
}
```

### `GET /categories`
Returns `{ "categories": [...] }` sorted by `name`.

### `GET /pages`
Returns published `store_pages` plus `header_menu` and `footer_menu`. Pass `?slug=<slug>` to fetch a single published page (`{ "page": {...} }`).

```json
{
  "pages": [
    {
      "id": "...",
      "title": "About Us",
      "slug": "about-us",
      "page_type": "custom",
      "content_json": { "type": "doc", "content": [] },
      "show_in_header": true,
      "show_in_footer": true,
      "nav_order": 1,
      "footer_order": 1,
      "seo_title": null,
      "seo_description": null,
      "updated_at": "2026-12-01T00:00:00Z"
    }
  ],
  "header_menu": [{ "id": "...", "title": "About Us", "slug": "about-us", "nav_order": 1 }],
  "footer_menu": [{ "id": "...", "title": "About Us", "slug": "about-us", "footer_order": 1 }]
}
```

`content_json` is raw rich text. A `columns` node holds 2 to 4 `column` nodes, each with normal block content; a renderer that does not know these nodes should render the `column` children one after another, in order.

### `GET /shipping-methods`
Returns `{ "shippingMethods": [...] }` for active shipping methods sorted by `rate`.

### `GET /discounts/validate?code=SAVE10` (or `POST /discounts/validate` with `{ "code": "SAVE10" }`)
Validates an active discount code, expiration, start date, and usage limit.

```json
{
  "valid": true,
  "discount": {
    "id": "...",
    "code": "SAVE10",
    "type": "percentage",
    "value": 10,
    "min_order_amount": 25
  }
}
```

### `POST /checkout`
Creates a Stripe Connect Checkout Session and validates stock per variant (or parent product when `has_variants` is false) and store status.

Request body:
```json
{
  "items": [
    { "productId": "<uuid>", "variantId": "<uuid>", "quantity": 1 }
  ],
  "shipping_rate_id": "<uuid>",
  "discount_code": "SAVE10",
  "customer_details": {
    "email": "shopper@example.com",
    "firstName": "Jane",
    "lastName": "Doe"
  },
  "success_url": "https://customsite.com/success",
  "cancel_url": "https://customsite.com/cart"
}
```

Response:
```json
{ "url": "https://checkout.stripe.com/c/pay/..." }
```

If `shipping_rate_id` is left out, the cheapest available option for the address is used. Send it whenever the shopper has chosen a delivery option.

---

## 5. Handling Variants on a Custom Site

1. Render buttons for each `group` in `product.product_option_groups`.
2. Track `selectedOptions: Record<string, string>` (initialized from `default_variant_id`).
3. Find the matching variant:
   ```ts
   const selectedVariant = product.product_variants.find((v) =>
     Object.entries(selectedOptions).every(
       ([groupName, value]) => v.option_values[groupName] === value
     )
   );
   ```
4. Display `selectedVariant.image_url || product.image_urls?.[0]`, `selectedVariant.price`, and disable Add to Cart if `!selectedVariant || selectedVariant.stock <= 0`.
5. Pass `variantId: selectedVariant.id` in `pixeo.createCheckout({ items: [...] })`.

---

## 6. Error Format

All errors return JSON with `{ "error": { "code": "...", "message": "..." } }`:
- `400` `BAD_REQUEST` / `DATABASE_ERROR` / `MISSING_CODE`
- `403` `STORE_CHECKOUT_DISABLED`
- `404` `NOT_FOUND` / `STORE_NOT_FOUND`
- `409` `STORE_CURRENCY_INVALID`
- `500` `INTERNAL_SERVER_ERROR`
