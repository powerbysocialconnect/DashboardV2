export const MAX_CSV_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_CSV_ROWS = 10_000;

/**
 * Strips leading spreadsheet formula triggers (=, +, -, @, tab, CR) so exported
 * or imported text can never execute formulas in Excel/Sheets.
 * Leaves legitimate negative numbers (e.g. "-5.00") untouched when numericOnly is true.
 */
export function stripCsvFormulaInjection(value: string): string {
  if (!value) return "";
  let cleaned = value;
  while (cleaned.length > 0 && /^[=+\-@\t\r]/.test(cleaned)) {
    // Allow negative decimal numbers (like -12.50) to be parsed as numbers elsewhere
    if (/^-\d+(\.\d+)?$/.test(cleaned.trim())) break;
    cleaned = cleaned.slice(1);
  }
  return cleaned.trim();
}

/**
 * Strips dangerous HTML tags and inline JS handlers from imported product descriptions
 * while preserving simple formatting tags (p, br, ul, ol, li, strong, em, b, i, h2, h3, h4).
 */
export function sanitizeImportHtml(raw: string): string {
  if (!raw) return "";
  let html = raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(iframe|object|embed|form|input|button|meta|link|base)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(iframe|object|embed|form|input|button|meta|link|base)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/data\s*:\s*text\/html/gi, "");

  // Keep text concise & clean
  html = html.trim();
  return html.length > 20_000 ? html.slice(0, 20_000) : html;
}

export function detectCsvDelimiter(sampleLine: string): "," | ";" {
  let commas = 0;
  let semis = 0;
  let inQuotes = false;
  for (let i = 0; i < sampleLine.length; i += 1) {
    const ch = sampleLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commas += 1;
      else if (ch === ";") semis += 1;
    }
  }
  return semis > commas ? ";" : ",";
}

export interface ParsedCsvTable {
  headers: string[];
  rows: Record<string, string>[];
  truncated: boolean;
}

/**
 * Zero-dependency RFC-4180 CSV parser supporting UTF-8 BOM, quoted multiline cells,
 * escaped quotes (""), comma or semicolon delimiters, and row/size caps.
 */
export function parseCsvText(rawInput: string): ParsedCsvTable {
  if (Buffer.byteLength(rawInput, "utf8") > MAX_CSV_BYTES) {
    throw new Error("This export file is larger than 20 MB. Split it into smaller files and try again.");
  }

  const text = rawInput.replace(/^\uFEFF/, "");
  const firstNewline = text.indexOf("\n");
  const headerSample = firstNewline >= 0 ? text.slice(0, firstNewline) : text;
  const delimiter = detectCsvDelimiter(headerSample);

  const rawRows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let truncated = false;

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
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      rawRows.push(row);
      row = [];
      cell = "";
      i += 1;
      if (rawRows.length > MAX_CSV_ROWS + 1) {
        truncated = true;
        break;
      }
    } else if (ch === "\n") {
      row.push(cell);
      rawRows.push(row);
      row = [];
      cell = "";
      if (rawRows.length > MAX_CSV_ROWS + 1) {
        truncated = true;
        break;
      }
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rawRows.push(row);
  }

  const nonEmptyRows = rawRows.filter((r) => r.some((c) => c.trim().length > 0));
  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [], truncated: false };
  }

  const headers = nonEmptyRows[0].map((h) => h.trim());
  const dataRows: Record<string, string>[] = [];

  for (let r = 1; r < nonEmptyRows.length && dataRows.length < MAX_CSV_ROWS; r += 1) {
    const values = nonEmptyRows[r];
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const header = headers[c];
      if (!header) continue;
      record[header] = values[c] ?? "";
    }
    dataRows.push(record);
  }

  return { headers, rows: dataRows, truncated };
}
