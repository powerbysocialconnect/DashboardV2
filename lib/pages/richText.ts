import { generateHTML } from "@tiptap/html";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import Youtube from "@tiptap/extension-youtube";
import sanitizeHtml from "sanitize-html";
import { Column, Columns, ColumnsDocument, MAX_COLUMNS, MIN_COLUMNS } from "./columns";

export function getRichTextExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3, 4] },
      // Replaced by ColumnsDocument, which also lets the page hold a set of columns.
      document: false,
    }),
    ColumnsDocument,
    Underline,
    Link.configure({
      openOnClick: false,
      autolink: true,
      HTMLAttributes: {
        rel: "noopener noreferrer",
      },
    }),
    Image,
    TextAlign.configure({
      types: ["heading", "paragraph"],
    }),
    Table.configure({
      resizable: false,
    }),
    TableRow,
    TableHeader,
    TableCell,
    Youtube.configure({
      nocookie: true,
    }),
    Columns,
    Column,
  ];
}

export function plainTextToTiptapDoc(text?: string): Record<string, unknown> {
  const lines = (text || "").split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return {
      type: "doc",
      content: [{ type: "paragraph" }],
    };
  }
  return {
    type: "doc",
    content: lines.map((line) => ({
      type: "paragraph",
      content: [{ type: "text", text: line }],
    })),
  };
}

export function tiptapDocToPlainText(doc: any): string {
  if (!doc || typeof doc !== "object") return "";
  const blocks: string[] = [];

  function extractText(node: any): string {
    if (!node) return "";
    if (node.type === "text" && typeof node.text === "string") return node.text;
    if (node.type === "columns" && Array.isArray(node.content)) {
      // One block of text per column, in reading order.
      return node.content
        .flatMap((col: any) => (Array.isArray(col?.content) ? col.content.map(extractText) : []))
        .map((t: string) => t.trim())
        .filter(Boolean)
        .join("\n\n");
    }
    if (Array.isArray(node.content)) {
      return node.content.map(extractText).join("");
    }
    return "";
  }

  for (const child of doc.content || []) {
    const t = extractText(child).trim();
    if (t) blocks.push(t);
  }
  return blocks.join("\n\n");
}

function isAllowedImageSrc(src: string): boolean {
  if (src.startsWith("/")) return true;
  try {
    const url = new URL(src);
    return (
      url.protocol === "https:" &&
      (url.hostname.endsWith(".supabase.co") || url.hostname === "supabase.co") &&
      url.pathname.includes("/storage/")
    );
  } catch {
    return false;
  }
}

function isAllowedHref(href: string): boolean {
  if (href.startsWith("/")) return true;
  try {
    const url = new URL(href);
    return ["https:", "http:", "mailto:", "tel:"].includes(url.protocol);
  } catch {
    return false;
  }
}

/**
 * Columns never nest. The editor refuses to build that, but a saved doc could come from anywhere,
 * so move the content of any column found inside a column up into the outer column.
 */
export function flattenNestedColumns(node: any, insideColumns = false): any {
  if (!node || typeof node !== "object") return node;
  if (!Array.isArray(node.content)) return node;
  const isColumns = node.type === "columns";
  const content: any[] = [];
  for (const child of node.content) {
    if (insideColumns && child?.type === "columns") {
      for (const col of child.content || []) {
        for (const inner of col?.content || []) content.push(flattenNestedColumns(inner, true));
      }
    } else {
      content.push(flattenNestedColumns(child, insideColumns || isColumns));
    }
  }
  return { ...node, content };
}

export function renderSanitizedRichTextHtml(
  doc: Record<string, unknown>,
  resolveStoreLink?: (path: string) => string
): string {
  const rawHtml = generateHTML(flattenNestedColumns(doc) as any, getRichTextExtensions());

  return sanitizeHtml(rawHtml, {
    allowedTags: [
      "p",
      "h2",
      "h3",
      "h4",
      "strong",
      "em",
      "u",
      "s",
      "blockquote",
      "ul",
      "ol",
      "li",
      "a",
      "img",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "hr",
      "br",
      "div",
      "iframe",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title"],
      p: ["style"],
      h2: ["style"],
      h3: ["style"],
      h4: ["style"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
      iframe: ["src", "width", "height", "allowfullscreen", "frameborder"],
      div: [
        {
          name: "data-pxc-columns",
          multiple: false,
          values: Array.from({ length: MAX_COLUMNS - MIN_COLUMNS + 1 }, (_, i) => String(MIN_COLUMNS + i)),
        },
        "data-pxc-column",
      ],
    },
    allowedStyles: {
      "*": {
        "text-align": [/^(left|center|right|justify)$/],
      },
    },
    allowedIframeHostnames: ["www.youtube.com", "www.youtube-nocookie.com"],
    transformTags: {
      a: (tagName, attribs) => {
        const href = (attribs.href || "").trim();
        if (!isAllowedHref(href)) {
          return { tagName: "span", attribs: {} };
        }
        const resolved =
          href.startsWith("/") && resolveStoreLink ? resolveStoreLink(href) : href;
        const isExternal = /^https?:/i.test(resolved);
        return {
          tagName,
          attribs: {
            href: resolved,
            ...(attribs.target === "_blank" && isExternal
              ? { target: "_blank", rel: "noopener noreferrer" }
              : isExternal
              ? { rel: "noopener noreferrer" }
              : {}),
          },
        };
      },
      img: (tagName, attribs) => {
        const src = (attribs.src || "").trim();
        if (!isAllowedImageSrc(src)) {
          return { tagName: "span", attribs: {} };
        }
        return {
          tagName,
          attribs: {
            src,
            alt: attribs.alt || "",
            ...(attribs.title ? { title: attribs.title } : {}),
          },
        };
      },
    },
  });
}
