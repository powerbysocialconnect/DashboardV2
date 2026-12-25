import { generateHTML } from "@tiptap/html";
import { isSafeRelativePath } from "@/lib/safeAssetUrl";
import { Mark } from "@tiptap/core";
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

/** "Label" style: small, uppercase, tracked text. Renders as a span with one fixed class. */
export const LabelMark = Mark.create({
  name: "pxcLabel",
  parseHTML() {
    return [{ tag: "span.pxc-label" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", { ...HTMLAttributes, class: "pxc-label" }, 0];
  },
});

export function getRichTextExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3, 4] },
      // Replaced by ColumnsDocument, which also lets the page hold a set of columns.
      document: false,
    }),
    ColumnsDocument,
    LabelMark,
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
  if (isSafeRelativePath(src)) return true;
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
  if (isSafeRelativePath(href)) return true;
  try {
    const url = new URL(href);
    return ["https:", "http:", "mailto:", "tel:"].includes(url.protocol);
  } catch {
    return false;
  }
}

/**
 * Columns only live at the top level of a page. The editor refuses to build them anywhere else,
 * but a saved doc could come from anywhere, so a "columns" block found inside a column, a list,
 * a quote or any other block is replaced by its column contents, in order. Nothing is lost.
 */
export function flattenNestedColumns(node: any, parentIsDoc = true): any {
  if (!node || typeof node !== "object") return node;
  if (!Array.isArray(node.content)) return node;
  const isDoc = node.type === "doc";
  const content: any[] = [];
  for (const child of node.content) {
    if (child?.type === "columns" && !isDoc) {
      for (const col of child.content || []) {
        for (const inner of col?.content || []) content.push(flattenNestedColumns(inner, false));
      }
    } else {
      content.push(flattenNestedColumns(child, false));
    }
  }
  return { ...node, content };
}

/**
 * For editors that have no columns (product text, custom fields): turns pasted columns HTML
 * into plain blocks by dropping the two wrapper divs and keeping what is inside, in order.
 */
export function unwrapColumnsHtml(html: string): string {
  if (!html.includes("data-pxc-column")) return html;
  const token = /<div\b[^>]*>|<\/div\s*>/gi;
  const stack: boolean[] = [];
  let out = "";
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = token.exec(html))) {
    const t = m[0];
    if (t.startsWith("</")) {
      const wrapper = stack.pop();
      out += html.slice(last, m.index);
      if (!wrapper) out += t;
    } else {
      const wrapper = /\bdata-pxc-columns?\b/i.test(t);
      stack.push(wrapper);
      out += html.slice(last, m.index);
      if (!wrapper) out += t;
    }
    last = m.index + t.length;
  }
  return out + html.slice(last);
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
      "span",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title"],
      p: ["style"],
      h2: ["style"],
      h3: ["style"],
      h4: ["style"],
      span: [{ name: "class", multiple: false, values: ["pxc-label"] }],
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
        // The page is not on this website right now: keep the words, drop the link.
        if (!resolved) return { tagName: "span", attribs: {} };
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
