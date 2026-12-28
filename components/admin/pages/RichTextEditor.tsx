"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useEditor, useEditorState, EditorContent } from "@tiptap/react";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Heading2,
  Heading3,
  Heading4,
  Tag,
  List,
  ListOrdered,
  Quote,
  Minus,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Link as LinkIcon,
  Unlink,
  Image as ImageIcon,
  Video as YoutubeIcon,
  Table as TableIcon,
  Columns3,
  Undo,
  Redo,
  RemoveFormatting,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getRichTextExtensions,
  plainTextToTiptapDoc,
  tiptapDocToPlainText,
  unwrapColumnsHtml,
} from "@/lib/pages/richText";
import { findColumnsAt, MAX_COLUMNS, MIN_COLUMNS } from "@/lib/pages/columns";

/** One shared empty list: a fresh [] each render restarts the link-picker fetch without end. */
const NO_PAGES: Array<{ slug: string; title: string }> = [];

export interface InternalLinkOption {
  label: string;
  path: string;
  group: "Pages" | "Products" | "Categories";
}

interface RichTextEditorProps {
  valueDoc?: Record<string, unknown> | null;
  valueText?: string;
  onChange: (doc: Record<string, unknown>, plainText: string) => void;
  storeId?: string;
  storePages?: Array<{ slug: string; title: string }>;
  placeholder?: string;
  /** Hide the text-align buttons (for HTML that is stored without inline styles). */
  hideAlign?: boolean;
  /**
   * Show the Columns button. Only turn this on where the saved output can show columns
   * (page text on the store and website pages). Product text and custom storefront fields leave it off.
   */
  enableColumns?: boolean;
  /**
   * Send the store with picture uploads so they count towards the store's storage and stop when it is full.
   * Only for owners editing their own store.
   */
  countUploadsTowardsStorage?: boolean;
}

function cleanPastedHtml(html: string): string {
  // Strip inline styles, classes, font tags, and MS Office/Google Docs wrappers on paste
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/?(?:font|span|o:p)[^>]*>/gi, "")
    .replace(/\s(?:style|class|id|dir|lang)="[^"]*"/gi, "")
    .replace(/\s(?:style|class|id|dir|lang)='[^']*'/gi, "");
}

export function RichTextEditor({
  valueDoc,
  valueText,
  onChange,
  storeId,
  storePages = NO_PAGES,
  placeholder = "Start writing rich content...",
  hideAlign = false,
  enableColumns = false,
  countUploadsTowardsStorage = false,
}: RichTextEditorProps) {
  const initialContent = useMemo(() => {
    if (valueDoc && typeof valueDoc === "object" && valueDoc.type === "doc") {
      return valueDoc;
    }
    return plainTextToTiptapDoc(valueText || "");
  }, []); // only for initial mount

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const isInternalUpdate = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [youtubeOpen, setYoutubeOpen] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [internalLinks, setInternalLinks] = useState<InternalLinkOption[]>([]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [...getRichTextExtensions(), Placeholder.configure({ placeholder })],
    content: initialContent,
    editorProps: {
      transformPastedHTML: (html: string) =>
        cleanPastedHtml(enableColumns ? html : unwrapColumnsHtml(html)),
      attributes: {
        class:
          "prose prose-sm max-w-none min-h-[220px] p-4 focus:outline-none text-foreground [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-muted-foreground/40 [&_blockquote]:pl-3 [&_blockquote]:italic [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-border [&_th]:p-2 [&_th]:bg-muted/50 [&_td]:border [&_td]:border-border [&_td]:p-2 [&_a]:text-primary [&_a]:underline [&_img]:max-w-full [&_img]:rounded-md [&_img]:my-3",
      },
    },
    onUpdate: ({ editor: ed }) => {
      isInternalUpdate.current = true;
      const json = ed.getJSON() as Record<string, unknown>;
      const plain = tiptapDocToPlainText(json);
      onChangeRef.current(json, plain);
    },
  });

  // Re-render when the cursor moves in or out of a set of columns (a plain cursor move does not re-render the toolbar).
  const columnsState = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      const found = enableColumns && ed ? findColumnsAt(ed.state.selection.$from) : null;
      return { inColumns: Boolean(found), count: found?.node.childCount ?? 0 };
    },
  });

  // Sync external changes (e.g., switching sections)
  useEffect(() => {
    if (!editor) return;
    if (isInternalUpdate.current) {
      isInternalUpdate.current = false;
      return;
    }
    const nextContent =
      valueDoc && typeof valueDoc === "object" && valueDoc.type === "doc"
        ? valueDoc
        : plainTextToTiptapDoc(valueText || "");
    const currentJson = JSON.stringify(editor.getJSON());
    const nextJson = JSON.stringify(nextContent);
    if (currentJson !== nextJson) {
      editor.commands.setContent(nextContent, { emitUpdate: false });
    }
  }, [editor, valueDoc, valueText]);

  // Fetch products & categories for internal link picker
  useEffect(() => {
    const pageOpts: InternalLinkOption[] = storePages.map((p) => ({
      label: p.title || p.slug,
      path: `/pages/${p.slug}`,
      group: "Pages",
    }));

    if (!storeId) {
      setInternalLinks(pageOpts);
      return;
    }

    let cancelled = false;
    (async () => {
      const opts: InternalLinkOption[] = [...pageOpts];
      try {
        const [prodRes, catRes] = await Promise.all([
          fetch(`/api/headless/stores/${storeId}/products?limit=50`).catch(() => null),
          fetch(`/api/headless/stores/${storeId}/categories`).catch(() => null),
        ]);
        if (prodRes && prodRes.ok) {
          const pData = await prodRes.json();
          const products = Array.isArray(pData?.products) ? pData.products : Array.isArray(pData) ? pData : [];
          for (const pr of products) {
            if (pr?.slug || pr?.id) {
              opts.push({
                label: pr.name || pr.title || pr.slug || pr.id,
                path: `/products/${pr.slug || pr.id}`,
                group: "Products",
              });
            }
          }
        }
        if (catRes && catRes.ok) {
          const cData = await catRes.json();
          const cats = Array.isArray(cData?.categories) ? cData.categories : Array.isArray(cData) ? cData : [];
          for (const c of cats) {
            if (c?.slug || c?.id) {
              opts.push({
                label: c.name || c.slug || c.id,
                path: `/collections/${c.slug || c.id}`,
                group: "Categories",
              });
            }
          }
        }
      } catch {
        // Ignore network errors for optional link picker
      }
      if (!cancelled) setInternalLinks(opts);
    })();

    return () => {
      cancelled = true;
    };
  }, [storeId, storePages]);

  if (!editor) {
    return (
      <div className="border rounded-md p-4 min-h-[220px] text-sm text-muted-foreground">
        Loading editor...
      </div>
    );
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError(null);
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (countUploadsTowardsStorage && storeId) fd.append("storeId", storeId);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Image upload failed");
      }
      editor.chain().focus().setImage({ src: data.url, alt: file.name }).run();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingImage(false);
    }
  };

  const applyLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const isExternal = /^https?:\/\//i.test(trimmed);
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({
        href: trimmed,
        target: isExternal ? "_blank" : undefined,
        rel: isExternal ? "noopener noreferrer" : undefined,
      })
      .run();
    setLinkOpen(false);
    setLinkUrl("");
  };

  const applyYoutube = () => {
    const trimmed = youtubeUrl.trim();
    if (trimmed) {
      editor.commands.setYoutubeVideo({ src: trimmed });
    }
    setYoutubeOpen(false);
    setYoutubeUrl("");
  };

  const inColumns = columnsState?.inColumns ?? false;
  const columnCount = columnsState?.count ?? 0;

  const btnCls = (active: boolean) =>
    `h-7 w-7 p-0 ${active ? "bg-muted text-foreground" : "text-muted-foreground"}`;

  return (
    <div className="border rounded-md bg-background overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 p-1.5 border-b bg-muted/30">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Heading 2"
          className={btnCls(editor.isActive("heading", { level: 2 }))}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Heading 3"
          className={btnCls(editor.isActive("heading", { level: 3 }))}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Heading 4"
          className={btnCls(editor.isActive("heading", { level: 4 }))}
          onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
        >
          <Heading4 className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Label: small capitals above a heading"
          aria-label="Label style"
          className={btnCls(editor.isActive("pxcLabel"))}
          onClick={() => editor.chain().focus().toggleMark("pxcLabel").run()}
        >
          <Tag className="h-3.5 w-3.5" />
        </Button>

        <div className="w-px h-4 bg-border mx-1" />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Bold"
          className={btnCls(editor.isActive("bold"))}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Italic"
          className={btnCls(editor.isActive("italic"))}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Underline"
          className={btnCls(editor.isActive("underline"))}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Strikethrough"
          className={btnCls(editor.isActive("strike"))}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </Button>

        <div className="w-px h-4 bg-border mx-1" />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Bullet List"
          className={btnCls(editor.isActive("bulletList"))}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Ordered List"
          className={btnCls(editor.isActive("orderedList"))}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Blockquote"
          className={btnCls(editor.isActive("blockquote"))}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Horizontal Rule"
          className={btnCls(false)}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          <Minus className="h-3.5 w-3.5" />
        </Button>

        <div className="w-px h-4 bg-border mx-1" />

        {!hideAlign && (
          <>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Align Left"
          className={btnCls(editor.isActive({ textAlign: "left" }))}
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Align Center"
          className={btnCls(editor.isActive({ textAlign: "center" }))}
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Align Right"
          className={btnCls(editor.isActive({ textAlign: "right" }))}
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
        >
          <AlignRight className="h-3.5 w-3.5" />
        </Button>

        <div className="w-px h-4 bg-border mx-1" />
          </>
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Insert Link"
          className={btnCls(editor.isActive("link") || linkOpen)}
          onClick={() => {
            const prev = editor.getAttributes("link").href || "";
            setLinkUrl(prev);
            setLinkOpen((v) => !v);
            setYoutubeOpen(false);
          }}
        >
          <LinkIcon className="h-3.5 w-3.5" />
        </Button>
        {editor.isActive("link") && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Remove Link"
            className={btnCls(false)}
            onClick={() => editor.chain().focus().unsetLink().run()}
          >
            <Unlink className="h-3.5 w-3.5" />
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Upload Image"
          disabled={uploadingImage}
          className={btnCls(false)}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploadingImage ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImageIcon className="h-3.5 w-3.5" />
          )}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
          className="hidden"
          onChange={handleImageUpload}
        />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Embed YouTube"
          className={btnCls(youtubeOpen)}
          onClick={() => {
            setYoutubeOpen((v) => !v);
            setLinkOpen(false);
          }}
        >
          <YoutubeIcon className="h-3.5 w-3.5" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Insert 3x3 Table"
          className={btnCls(editor.isActive("table"))}
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
        >
          <TableIcon className="h-3.5 w-3.5" />
        </Button>

        {enableColumns && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Columns"
            aria-label="Columns"
            aria-expanded={columnsOpen}
            className={btnCls(inColumns || columnsOpen)}
            onClick={() => {
              setColumnsOpen((v) => !v);
              setLinkOpen(false);
              setYoutubeOpen(false);
            }}
          >
            <Columns3 className="h-3.5 w-3.5" />
          </Button>
        )}

        <div className="w-px h-4 bg-border mx-1" />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Clear Formatting"
          className={btnCls(false)}
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        >
          <RemoveFormatting className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Undo"
          disabled={!editor.can().undo()}
          className={btnCls(false)}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Redo"
          disabled={!editor.can().redo()}
          className={btnCls(false)}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Table controls when cursor is inside a table */}
      {editor.isActive("table") && (
        <div className="flex flex-wrap items-center gap-1 px-2 py-1 border-b bg-muted/20 text-xs">
          <span className="text-muted-foreground mr-1">Table:</span>
          <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" onClick={() => editor.chain().focus().addRowAfter().run()}>
            + Row
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" onClick={() => editor.chain().focus().addColumnAfter().run()}>
            + Col
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" onClick={() => editor.chain().focus().deleteRow().run()}>
            - Row
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" onClick={() => editor.chain().focus().deleteColumn().run()}>
            - Col
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs text-destructive" onClick={() => editor.chain().focus().deleteTable().run()}>
            Delete Table
          </Button>
        </div>
      )}

      {/* Columns controls */}
      {enableColumns && (columnsOpen || inColumns) && (
        <div
          className="flex flex-wrap items-center gap-1 px-2 py-1 border-b bg-muted/20 text-xs"
          role="group"
          aria-label="Columns"
        >
          {inColumns ? (
            <>
              <span className="text-muted-foreground mr-1">Columns ({columnCount}):</span>
              <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={columnCount >= MAX_COLUMNS} onClick={() => editor.chain().focus().addColumn().run()}>
                + Column
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={columnCount <= MIN_COLUMNS} onClick={() => editor.chain().focus().removeColumn().run()}>
                - Column
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs text-destructive" onClick={() => editor.chain().focus().deleteColumns().run()}>
                Delete columns
              </Button>
            </>
          ) : (
            <>
              <span className="text-muted-foreground mr-1">Add columns:</span>
              {Array.from({ length: MAX_COLUMNS - MIN_COLUMNS + 1 }, (_, i) => MIN_COLUMNS + i).map((n) => (
                <Button
                  key={n}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  onClick={() => {
                    editor.chain().focus().insertColumns(n).run();
                    setColumnsOpen(false);
                  }}
                >
                  {n} columns
                </Button>
              ))}
            </>
          )}
        </div>
      )}

      {/* Link popover bar */}
      {linkOpen && (
        <div className="p-2 border-b bg-muted/20 space-y-2">
          <div className="flex items-center gap-2">
            <Input
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://... or /pages/about"
              className="h-8 text-xs"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyLink();
                }
              }}
            />
            <Button type="button" size="sm" className="h-8 px-3 text-xs" onClick={applyLink}>
              Apply
            </Button>
          </div>
          {internalLinks.length > 0 && (
            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
              {internalLinks.map((opt) => (
                <button
                  key={`${opt.group}:${opt.path}`}
                  type="button"
                  onClick={() => setLinkUrl(opt.path)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] bg-background hover:bg-muted transition-colors"
                >
                  <ExternalLink className="h-2.5 w-2.5 text-muted-foreground" />
                  <span className="text-muted-foreground">{opt.group}:</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* YouTube bar */}
      {youtubeOpen && (
        <div className="p-2 border-b bg-muted/20 flex items-center gap-2">
          <Input
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            className="h-8 text-xs"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyYoutube();
              }
            }}
          />
          <Button type="button" size="sm" className="h-8 px-3 text-xs" onClick={applyYoutube}>
            Embed
          </Button>
        </div>
      )}

      {uploadError && (
        <div role="alert" className="px-3 py-1.5 text-xs text-destructive bg-destructive/10 border-b">
          {uploadError}
        </div>
      )}

      <EditorContent editor={editor} />
    </div>
  );
}
