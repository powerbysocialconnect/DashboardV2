"use client";

import { RichTextEditor } from "@/components/admin/pages/RichTextEditor";
import type { PartEditorProps } from "./shared";

export function TextEditor({ part, onChange, storeId, pages }: PartEditorProps) {
  return (
    <RichTextEditor
      storeId={storeId}
      storePages={pages}
      valueDoc={part.content_doc as Record<string, unknown> | undefined}
      valueText={part.content}
      enableColumns
      countUploadsTowardsStorage
      placeholder="Start typing. Use the bar above for headings, lists, links and pictures."
      onChange={(doc, plain) => onChange({ ...part, content_doc: doc, content: plain })}
    />
  );
}
