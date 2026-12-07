import { htmlToPlainText, looksLikeHtml } from "@/lib/products/sanitizeProductHtml";
import { productHtmlForEditor } from "@/lib/products/editorHtml";

/**
 * Headless product description fields. `description` stays plain text (as before rich text,
 * so existing storefronts don't print tags); `description_html` is the sanitised HTML to render.
 */
export function headlessDescription(raw: string | null | undefined): {
  description: string | null;
  description_html: string | null;
} {
  if (raw == null) return { description: null, description_html: null };
  const value = String(raw);
  return {
    description: looksLikeHtml(value) ? htmlToPlainText(value) : value,
    description_html: productHtmlForEditor(value) || null,
  };
}
