import { parseCsvText, sanitizeImportHtml, stripCsvFormulaInjection } from "./csv";
import { guessGenericMapping } from "./columnMatcher";
import type {
  GenericCsvColumnMapping,
  ImportSource,
  NormalizedImportOption,
  NormalizedImportProduct,
  NormalizedImportVariant,
  ParsedImportBundle,
} from "./types";

const MAX_VARIANTS_PER_PRODUCT = 100;

export function slugifyHandle(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return cleaned || "product";
}

function parsePrice(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9.,-]/g, "").trim();
  if (!cleaned) return null;
  // Handle European comma decimal when no dot is present
  const normalized =
    cleaned.includes(",") && !cleaned.includes(".")
      ? cleaned.replace(",", ".")
      : cleaned.replace(/,/g, "");
  const num = Number.parseFloat(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

function parseIntSafe(raw: string | undefined, fallback = 0): number {
  if (!raw) return fallback;
  const num = Number.parseInt(raw.replace(/[^0-9-]/g, ""), 10);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
}

function parseWeightKg(raw: string | undefined, unit: "g" | "kg" = "kg"): number | null {
  if (!raw) return null;
  const num = Number.parseFloat(raw.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(num) || num < 0) return null;
  const kg = unit === "g" ? num / 1000 : num;
  return Math.round(kg * 1000) / 1000;
}

/**
 * Resolves Wix image references:
 * - Full https:// URLs stay as-is
 * - `wix:image://v1/<fileId>/...` -> `https://static.wixstatic.com/media/<fileId>`
 * - Bare Wix filenames (`<hash>~mv2.jpg`) -> `https://static.wixstatic.com/media/<filename>`
 */
export function resolveWixImageUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const wixUri = trimmed.match(/^wix:image:\/\/v1\/([^/]+)/i);
  if (wixUri?.[1]) {
    return `https://static.wixstatic.com/media/${wixUri[1]}`;
  }
  if (/^[a-zA-Z0-9_~.-]+\.(png|jpe?g|webp|gif)$/i.test(trimmed)) {
    return `https://static.wixstatic.com/media/${trimmed}`;
  }
  return null;
}

/**
 * Auto-detects the export platform from the CSV header row.
 */
export function detectCsvFormat(headers: string[]): ImportSource {
  const lower = new Set(headers.map((h) => h.trim().toLowerCase()));

  if (lower.has("handle") && lower.has("title") && (lower.has("variant price") || lower.has("option1 name"))) {
    return "shopify";
  }
  if (lower.has("handleid") && lower.has("fieldtype") && lower.has("name")) {
    return "wix";
  }
  if (
    lower.has("type") &&
    lower.has("name") &&
    (lower.has("regular price") || lower.has("attribute 1 name") || lower.has("parent"))
  ) {
    return "woocommerce";
  }
  return "csv";
}

function parseShopifyCsv(rows: Record<string, string>[]): ParsedImportBundle {
  const warnings: string[] = [];
  const grouped = new Map<string, Record<string, string>[]>();
  const order: string[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const handle = (r["Handle"] || "").trim().toLowerCase();
    if (!handle) {
      warnings.push(`Row ${i + 2} was skipped because it has no product web address (Handle).`);
      continue;
    }
    if (!grouped.has(handle)) {
      grouped.set(handle, []);
      order.push(handle);
    }
    grouped.get(handle)!.push(r);
  }

  const products: NormalizedImportProduct[] = [];
  const categorySet = new Set<string>();

  for (const handle of order) {
    const groupRows = grouped.get(handle)!;
    const first = groupRows[0];
    const name = stripCsvFormulaInjection(first["Title"] || "");
    if (!name) {
      warnings.push(`Product "${handle}" was skipped because it has no name.`);
      continue;
    }

    const description = sanitizeImportHtml(first["Body (HTML)"] || "");
    const brand = stripCsvFormulaInjection(first["Vendor"] || "") || null;
    const productType = stripCsvFormulaInjection(first["Type"] || "") || null;
    const tags = (first["Tags"] || "")
      .split(",")
      .map((t) => stripCsvFormulaInjection(t))
      .filter(Boolean);
    const metaTitle = stripCsvFormulaInjection(first["SEO Title"] || "") || null;
    const metaDescription = stripCsvFormulaInjection(first["SEO Description"] || "") || null;

    const categories: string[] = [];
    if (productType) {
      categories.push(productType);
      categorySet.add(productType);
    }
    const collectionCol = stripCsvFormulaInjection(first["Collection"] || first["Product Category"] || "");
    if (collectionCol && !categories.includes(collectionCol)) {
      categories.push(collectionCol);
      categorySet.add(collectionCol);
    }

    // Collect images ordered by Image Position
    const imagePairs: Array<{ pos: number; url: string }> = [];
    const seenImages = new Set<string>();
    for (const r of groupRows) {
      const img = (r["Image Src"] || "").trim();
      if (img && /^https?:\/\//i.test(img) && !seenImages.has(img)) {
        seenImages.add(img);
        imagePairs.push({ pos: parseIntSafe(r["Image Position"], imagePairs.length + 1), url: img });
      }
      const varImg = (r["Variant Image"] || "").trim();
      if (varImg && /^https?:\/\//i.test(varImg) && !seenImages.has(varImg)) {
        seenImages.add(varImg);
        imagePairs.push({ pos: 999 + imagePairs.length, url: varImg });
      }
    }
    imagePairs.sort((a, b) => a.pos - b.pos);
    const imageUrls = imagePairs.map((p) => p.url);

    // Build options & variants
    const optNames = [
      stripCsvFormulaInjection(first["Option1 Name"] || ""),
      stripCsvFormulaInjection(first["Option2 Name"] || ""),
      stripCsvFormulaInjection(first["Option3 Name"] || ""),
    ].filter((n) => n && n.toLowerCase() !== "title");

    const optValuesMap = new Map<string, Set<string>>();
    for (const n of optNames) optValuesMap.set(n, new Set());

    const variants: NormalizedImportVariant[] = [];
    const prodWarnings: string[] = [];

    for (const r of groupRows) {
      const price = parsePrice(r["Variant Price"]);
      const sku = stripCsvFormulaInjection(r["Variant SKU"] || "") || null;
      const opt1 = stripCsvFormulaInjection(r["Option1 Value"] || "");
      const opt2 = stripCsvFormulaInjection(r["Option2 Value"] || "");
      const opt3 = stripCsvFormulaInjection(r["Option3 Value"] || "");

      // Image-only continuation rows in Shopify CSV have no Variant Price and no Option1 Value
      if (price === null && !sku && !opt1) continue;

      const compareAt = parsePrice(r["Variant Compare At Price"]);
      const stock = parseIntSafe(r["Variant Inventory Qty"], 0);
      const weight = parseWeightKg(r["Variant Grams"], "g");
      const barcode = stripCsvFormulaInjection(r["Variant Barcode"] || "") || null;
      const varImg = (r["Variant Image"] || "").trim();

      const optRecord: Record<string, string> = {};
      const vals = [opt1, opt2, opt3];
      for (let idx = 0; idx < optNames.length; idx += 1) {
        const val = vals[idx];
        if (val && val.toLowerCase() !== "default title") {
          optRecord[optNames[idx]] = val;
          optValuesMap.get(optNames[idx])!.add(val);
        }
      }

      if (variants.length >= MAX_VARIANTS_PER_PRODUCT) {
        prodWarnings.push(`"${name}" has more than ${MAX_VARIANTS_PER_PRODUCT} variants; extra variants were skipped.`);
        break;
      }

      variants.push({
        options: optRecord,
        sku,
        price: price ?? 0,
        compareAtPrice: compareAt && compareAt > (price ?? 0) ? compareAt : null,
        stock,
        barcode,
        weight,
        imageUrl: varImg && /^https?:\/\//i.test(varImg) ? varImg : null,
        isDefault: variants.length === 0,
      });
    }

    const baseVariant = variants[0];
    const hasMultiVariants = optNames.length > 0 && variants.length > 0;
    const options: NormalizedImportOption[] = hasMultiVariants
      ? optNames
          .map((n) => ({ name: n, values: Array.from(optValuesMap.get(n) ?? []) }))
          .filter((o) => o.values.length > 0)
      : [];

    const cleanHandle = slugifyHandle(handle);

    products.push({
      externalKey: handle,
      name,
      description,
      handle: cleanHandle,
      price: baseVariant?.price ?? 0,
      compareAtPrice: baseVariant?.compareAtPrice ?? null,
      sku: baseVariant?.sku ?? null,
      barcode: baseVariant?.barcode ?? null,
      brand,
      productType,
      tags,
      weight: baseVariant?.weight ?? null,
      stock: variants.reduce((sum, v) => sum + v.stock, 0),
      trackInventory: true,
      imageUrls,
      categories,
      metaTitle,
      metaDescription,
      oldPaths: [`/products/${handle}`],
      options,
      variants: hasMultiVariants ? variants : [],
      ...(prodWarnings.length > 0 ? { warnings: prodWarnings } : {}),
    });
  }

  return {
    source: "shopify",
    products,
    categories: Array.from(categorySet).map((path) => ({ path })),
    warnings,
  };
}

function parseWooCsv(rows: Record<string, string>[]): ParsedImportBundle {
  const warnings: string[] = [];
  const parentsByKey = new Map<string, NormalizedImportProduct>();
  const products: NormalizedImportProduct[] = [];
  const categorySet = new Set<string>();
  const variationRows: Record<string, string>[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const rowType = (r["Type"] || "simple").trim().toLowerCase();
    if (rowType === "variation") {
      variationRows.push(r);
      continue;
    }

    const name = stripCsvFormulaInjection(r["Name"] || "");
    if (!name) {
      warnings.push(`Row ${i + 2} was skipped because it has no product name.`);
      continue;
    }

    const regularPrice = parsePrice(r["Regular price"]) ?? 0;
    const salePrice = parsePrice(r["Sale price"]);
    const effectivePrice = salePrice !== null && salePrice < regularPrice ? salePrice : regularPrice;
    const compareAtPrice = salePrice !== null && salePrice < regularPrice ? regularPrice : null;

    const sku = stripCsvFormulaInjection(r["SKU"] || "") || null;
    const idKey = (r["ID"] || "").trim();
    const handle = slugifyHandle(name);

    const categories = (r["Categories"] || "")
      .split(",")
      .map((c) =>
        c
          .split(">")
          .map((seg) => stripCsvFormulaInjection(seg))
          .filter(Boolean)
          .join(" > ")
      )
      .filter(Boolean);
    for (const c of categories) categorySet.add(c);

    const tags = (r["Tags"] || "")
      .split(",")
      .map((t) => stripCsvFormulaInjection(t))
      .filter(Boolean);

    const imageUrls = (r["Images"] || "")
      .split(",")
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u));

    const description = sanitizeImportHtml(r["Description"] || r["Short description"] || "");
    const stock = parseIntSafe(r["Stock"], 0);
    const weight = parseWeightKg(r["Weight (kg)"] || r["Weight (lbs)"] || r["Weight"], "kg");

    const product: NormalizedImportProduct = {
      externalKey: sku || idKey || handle,
      name,
      description,
      handle,
      price: effectivePrice,
      compareAtPrice,
      salePrice: compareAtPrice ? effectivePrice : null,
      sku,
      tags,
      weight,
      stock,
      trackInventory: Boolean((r["Stock"] || "").trim()),
      imageUrls,
      categories,
      oldPaths: [`/product/${handle}`],
      options: [],
      variants: [],
    };

    products.push(product);
    if (sku) parentsByKey.set(sku.toLowerCase(), product);
    if (idKey) parentsByKey.set(`id:${idKey.toLowerCase()}`, product);
    if (idKey) parentsByKey.set(idKey.toLowerCase(), product);
  }

  // Attach WooCommerce variation rows to their parent variable product
  for (const r of variationRows) {
    const parentRef = (r["Parent"] || "").trim().toLowerCase();
    const parent = parentsByKey.get(parentRef);
    if (!parent) {
      warnings.push(`A product variation (SKU: ${r["SKU"] || "none"}) could not be matched to its parent product.`);
      continue;
    }
    if (parent.variants.length >= MAX_VARIANTS_PER_PRODUCT) continue;

    const options: Record<string, string> = {};
    for (let idx = 1; idx <= 6; idx += 1) {
      const attrName = stripCsvFormulaInjection(r[`Attribute ${idx} name`] || "");
      const attrVal = stripCsvFormulaInjection(r[`Attribute ${idx} value(s)`] || "");
      if (attrName && attrVal) {
        options[attrName] = attrVal;
        let opt = parent.options.find((o) => o.name.toLowerCase() === attrName.toLowerCase());
        if (!opt) {
          opt = { name: attrName, values: [] };
          parent.options.push(opt);
        }
        if (!opt.values.includes(attrVal)) opt.values.push(attrVal);
      }
    }

    const reg = parsePrice(r["Regular price"]) ?? parent.price;
    const sale = parsePrice(r["Sale price"]);
    const price = sale !== null && sale < reg ? sale : reg;
    const compareAt = sale !== null && sale < reg ? reg : null;
    const varImg = (r["Images"] || "").split(",")[0]?.trim() || null;

    parent.variants.push({
      options,
      sku: stripCsvFormulaInjection(r["SKU"] || "") || null,
      price,
      compareAtPrice: compareAt,
      salePrice: compareAt ? price : null,
      stock: parseIntSafe(r["Stock"], 0),
      weight: parseWeightKg(r["Weight (kg)"] || r["Weight"], "kg"),
      imageUrl: varImg && /^https?:\/\//i.test(varImg) ? varImg : null,
      isDefault: parent.variants.length === 0,
    });

    if (parent.price === 0 && price > 0) parent.price = price;
  }

  return {
    source: "woocommerce",
    products,
    categories: Array.from(categorySet).map((path) => ({ path })),
    warnings,
  };
}

function applyWixDiscount(
  regularPrice: number,
  discountMode: string,
  discountValue: number | null
): { price: number; compareAtPrice: number | null; salePrice: number | null } {
  const roundedRegular = Math.round(regularPrice * 100) / 100;
  if (!discountValue || discountValue <= 0 || roundedRegular <= 0) {
    return { price: roundedRegular, compareAtPrice: null, salePrice: null };
  }

  let discounted: number | null = null;
  if (discountMode === "PERCENT") {
    discounted = Math.max(0, Math.round(roundedRegular * (1 - discountValue / 100) * 100) / 100);
  } else if (discountMode === "AMOUNT" || discountMode === "FIXED AMOUNT") {
    discounted = Math.max(0, Math.round((roundedRegular - discountValue) * 100) / 100);
  }

  if (discounted !== null && discounted < roundedRegular) {
    return {
      price: discounted,
      compareAtPrice: roundedRegular,
      salePrice: discounted,
    };
  }
  return { price: roundedRegular, compareAtPrice: null, salePrice: null };
}

function parseWixCsv(rows: Record<string, string>[]): ParsedImportBundle {
  const warnings: string[] = [];
  const grouped = new Map<string, Record<string, string>[]>();
  const order: string[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const handleId = (r["handleId"] || "").trim();
    if (!handleId) {
      warnings.push(`Row ${i + 2} was skipped because it has no handleId.`);
      continue;
    }
    if (!grouped.has(handleId)) {
      grouped.set(handleId, []);
      order.push(handleId);
    }
    grouped.get(handleId)!.push(r);
  }

  const products: NormalizedImportProduct[] = [];
  const categorySet = new Set<string>();

  for (const handleId of order) {
    const group = grouped.get(handleId)!;
    const mainRow =
      group.find((r) => (r["fieldType"] || "").trim().toLowerCase() === "product") || group[0];
    const variantRows = group.filter(
      (r) => (r["fieldType"] || "").trim().toLowerCase() === "variant"
    );

    const name = stripCsvFormulaInjection(mainRow["name"] || "");
    if (!name) {
      warnings.push(`Wix product "${handleId}" was skipped because it has no name.`);
      continue;
    }

    const basePrice = parsePrice(mainRow["price"]) ?? 0;
    const discountMode = (mainRow["discountMode"] || "").trim().toUpperCase();
    const discountValue = parsePrice(mainRow["discountValue"]);
    const productPricing = applyWixDiscount(basePrice, discountMode, discountValue);

    const categories = (mainRow["collection"] || "")
      .split(";")
      .map((c) => stripCsvFormulaInjection(c))
      .filter(Boolean);
    for (const c of categories) categorySet.add(c);

    const imageUrls = (mainRow["productImageUrl"] || "")
      .split(";")
      .map((part) => resolveWixImageUrl(part))
      .filter((u): u is string => Boolean(u));

    const options: NormalizedImportOption[] = [];
    const optNames: string[] = [];
    for (let idx = 1; idx <= 6; idx += 1) {
      const optName = stripCsvFormulaInjection(mainRow[`productOptionName${idx}`] || "");
      const optDesc = mainRow[`productOptionDescription${idx}`] || "";
      if (optName) {
        optNames.push(optName);
        const vals = optDesc
          .split(";")
          .map((v) => stripCsvFormulaInjection(v.split(":")[0] || v))
          .filter(Boolean);
        options.push({ name: optName, values: vals });
      }
    }

    const variants: NormalizedImportVariant[] = [];
    const prodWarnings: string[] = [];

    for (const vr of variantRows) {
      if (variants.length >= MAX_VARIANTS_PER_PRODUCT) {
        prodWarnings.push(`"${name}" has more than ${MAX_VARIANTS_PER_PRODUCT} variants; extra variants were skipped.`);
        break;
      }
      const optMap: Record<string, string> = {};
      for (let idx = 1; idx <= optNames.length; idx += 1) {
        const val = stripCsvFormulaInjection(vr[`productOptionDescription${idx}`] || "");
        if (val) {
          optMap[optNames[idx - 1]] = val.split(":")[0].trim();
          const optDef = options[idx - 1];
          if (optDef && !optDef.values.includes(optMap[optNames[idx - 1]])) {
            optDef.values.push(optMap[optNames[idx - 1]]);
          }
        }
      }
      const surch = parsePrice(vr["surcharge"]) ?? 0;
      const vRegularPrice = parsePrice(vr["price"]) ?? basePrice + surch;
      const vDiscountMode = (vr["discountMode"] || "").trim().toUpperCase() || discountMode;
      const vDiscountValue = parsePrice(vr["discountValue"]) ?? discountValue;
      const vPricing = applyWixDiscount(vRegularPrice, vDiscountMode, vDiscountValue);
      const vImg = resolveWixImageUrl((vr["productImageUrl"] || "").split(";")[0] || "");
      const invRaw = (vr["inventory"] || "").trim().toLowerCase();
      const stock = invRaw === "in stock" ? 10 : invRaw === "out of stock" ? 0 : parseIntSafe(vr["inventory"], 0);

      variants.push({
        options: optMap,
        sku: stripCsvFormulaInjection(vr["sku"] || "") || null,
        price: vPricing.price,
        compareAtPrice: vPricing.compareAtPrice,
        salePrice: vPricing.salePrice,
        stock,
        weight: parseWeightKg(vr["weight"], "kg"),
        imageUrl: vImg,
        isDefault: variants.length === 0,
      });
    }

    const invMain = (mainRow["inventory"] || "").trim().toLowerCase();
    const trackInventory = invMain !== "in stock" && invMain !== "";
    const stock = invMain === "in stock" ? 10 : parseIntSafe(mainRow["inventory"], 0);
    const handle = slugifyHandle(name);

    products.push({
      externalKey: handleId,
      name,
      description: sanitizeImportHtml(mainRow["description"] || ""),
      handle,
      price: productPricing.price,
      compareAtPrice: productPricing.compareAtPrice,
      salePrice: productPricing.salePrice,
      sku: stripCsvFormulaInjection(mainRow["sku"] || "") || null,
      brand: stripCsvFormulaInjection(mainRow["brand"] || "") || null,
      tags: [],
      weight: parseWeightKg(mainRow["weight"], "kg"),
      stock,
      trackInventory,
      imageUrls,
      categories,
      oldPaths: [`/product-page/${handle}`],
      options: variants.length > 0 ? options.filter((o) => o.values.length > 0) : [],
      variants,
      ...(prodWarnings.length > 0 ? { warnings: prodWarnings } : {}),
    });
  }

  return {
    source: "wix",
    products,
    categories: Array.from(categorySet).map((path) => ({ path })),
    warnings,
  };
}

function parseGenericCsv(
  headers: string[],
  rows: Record<string, string>[],
  override?: GenericCsvColumnMapping
): ParsedImportBundle {
  const guessed = guessGenericMapping(headers);
  const map: GenericCsvColumnMapping = { ...guessed };
  if (override) {
    for (const [k, v] of Object.entries(override)) {
      const key = k as keyof GenericCsvColumnMapping;
      map[key] = typeof v === "string" && v.trim() ? v.trim() : undefined;
    }
  }
  if (!map.name) {
    throw new Error("Choose which column has the product name.");
  }
  if (!map.price) {
    throw new Error("Choose which column has the price.");
  }
  const warnings: string[] = [];
  const products: NormalizedImportProduct[] = [];
  const categorySet = new Set<string>();

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const name = map.name ? stripCsvFormulaInjection(r[map.name] || "") : "";
    if (!name) {
      warnings.push(`Row ${i + 2} was skipped because it has no product name.`);
      continue;
    }
    const regularPrice = map.price ? parsePrice(r[map.price]) ?? 0 : 0;
    const sale = map.salePrice ? parsePrice(r[map.salePrice]) : null;
    const price = sale !== null && sale < regularPrice ? sale : regularPrice;
    const compareAt = sale !== null && sale < regularPrice ? regularPrice : null;

    const category = map.category ? stripCsvFormulaInjection(r[map.category] || "") : "";
    if (category) categorySet.add(category);

    const imgRaw = map.imageUrl ? (r[map.imageUrl] || "").trim() : "";
    const imageUrls = imgRaw
      .split(/[,;]/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u));

    const sku = map.sku ? stripCsvFormulaInjection(r[map.sku] || "") || null : null;
    const handle = slugifyHandle(name);

    const options: NormalizedImportOption[] = [];
    const optMap: Record<string, string> = {};
    const sizeVal = map.size ? stripCsvFormulaInjection(r[map.size] || "") : "";
    const colourVal = map.colour ? stripCsvFormulaInjection(r[map.colour] || "") : "";
    if (sizeVal) {
      options.push({ name: "Size", values: [sizeVal] });
      optMap["Size"] = sizeVal;
    }
    if (colourVal) {
      options.push({ name: "Colour", values: [colourVal] });
      optMap["Colour"] = colourVal;
    }

    products.push({
      externalKey: sku || `${handle}-${i + 1}`,
      name,
      description: map.description ? sanitizeImportHtml(r[map.description] || "") : "",
      handle,
      price,
      compareAtPrice: compareAt,
      salePrice: compareAt ? price : null,
      sku,
      tags: [],
      stock: map.stock ? parseIntSafe(r[map.stock], 0) : 0,
      trackInventory: Boolean(map.stock && (r[map.stock] || "").trim()),
      imageUrls,
      categories: category ? [category] : [],
      oldPaths: [],
      options,
      variants:
        options.length > 0
          ? [
              {
                options: optMap,
                sku,
                price,
                compareAtPrice: compareAt,
                salePrice: compareAt ? price : null,
                stock: map.stock ? parseIntSafe(r[map.stock], 0) : 0,
                isDefault: true,
              },
            ]
          : [],
    });
  }

  return {
    source: "csv",
    products,
    categories: Array.from(categorySet).map((path) => ({ path })),
    warnings,
    detectedHeaders: headers,
  };
}

/**
 * Parses any supported CSV export (auto-detecting Shopify, WooCommerce, Wix, or generic spreadsheet).
 */
export function parseStoreImportCsv(
  csvText: string,
  opts?: { forceSource?: ImportSource; columnMapping?: GenericCsvColumnMapping }
): ParsedImportBundle {
  const table = parseCsvText(csvText);
  if (table.headers.length === 0 || table.rows.length === 0) {
    throw new Error("This export file appears to be empty.");
  }

  const detected = opts?.forceSource ?? detectCsvFormat(table.headers);
  let bundle: ParsedImportBundle;

  if (detected === "shopify") {
    bundle = parseShopifyCsv(table.rows);
  } else if (detected === "woocommerce") {
    bundle = parseWooCsv(table.rows);
  } else if (detected === "wix") {
    bundle = parseWixCsv(table.rows);
  } else {
    bundle = parseGenericCsv(table.headers, table.rows, opts?.columnMapping);
  }

  if (table.truncated) {
    bundle.warnings.push("Only the first 10,000 rows were read from this file.");
  }
  bundle.detectedHeaders = table.headers;
  return bundle;
}
