import type { GenericCsvColumnMapping } from "./types";

/**
 * Browser-safe helper to extract the first CSV header row (supports UTF-8 BOM,
 * quoted headers, and comma or semicolon delimiters) without loading Node Buffer.
 */
export function extractCsvHeaders(rawInput: string): string[] {
  const text = rawInput.replace(/^\uFEFF/, "");
  if (!text.trim()) return [];

  // Detect delimiter on the first line
  const firstNewline = text.indexOf("\n");
  const sampleLine = firstNewline >= 0 ? text.slice(0, firstNewline) : text;
  let commas = 0;
  let semis = 0;
  let inQ = false;
  for (let i = 0; i < sampleLine.length; i += 1) {
    const ch = sampleLine[i];
    if (ch === '"') inQ = !inQ;
    else if (!inQ) {
      if (ch === ",") commas += 1;
      else if (ch === ";") semis += 1;
    }
  }
  const delimiter = semis > commas ? ";" : ",";

  const headers: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      headers.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      headers.push(cell.trim());
      return headers.filter(Boolean);
    } else if (ch === "\n") {
      headers.push(cell.trim());
      return headers.filter(Boolean);
    } else {
      cell += ch;
    }
  }
  if (cell.trim().length > 0 || headers.length > 0) {
    headers.push(cell.trim());
  }
  return headers.filter(Boolean);
}

export function guessGenericMapping(headers: string[]): GenericCsvColumnMapping {
  const find = (patterns: RegExp[]) =>
    headers.find((h) => patterns.some((re) => re.test(h.trim())));

  return {
    name: find([/^name$/i, /^title$/i, /^product\s*name$/i]),
    price: find([/^price$/i, /^regular\s*price$/i, /^amount$/i]),
    salePrice: find([/^sale\s*price$/i, /^discount\s*price$/i]),
    description: find([/^description$/i, /^details$/i, /^body$/i]),
    category: find([/^category$/i, /^categories$/i, /^collection$/i]),
    imageUrl: find([/^image(\s*url)?$/i, /^photo(\s*url)?$/i, /^image\s*src$/i]),
    size: find([/^size$/i]),
    colour: find([/^colou?r$/i]),
    sku: find([/^sku$/i, /^code$/i]),
    stock: find([/^stock$/i, /^qty$/i, /^quantity$/i, /^inventory$/i]),
  };
}
