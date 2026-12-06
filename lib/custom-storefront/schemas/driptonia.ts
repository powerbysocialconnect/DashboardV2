import type { ContentSchema } from "../types"

/** Driptonia (shop.driptonia.com). Keys and limits follow Driptonia_Merchant_Content_Spec.md section 3. */
export const DRIPTONIA_STORE_ID = "4bc18a65-32c9-4008-922a-9b0c9a390797"

export const drip: ContentSchema = {
  key: "driptonia",
  label: "Driptonia",
  global: [
    { key: "header.logo", type: "image", label: "Header logo", help: "The drippy D shown next to the wordmark." },
    { key: "header.wordmark", type: "text", label: "Header wordmark", max: 24 },
    { key: "header.nav", type: "linkList", label: "Navigation links", max: 8, help: "Up to 8 links, in order." },
    { key: "tabs.details.intro", type: "textarea", label: "Details: intro", max: 400 },
    { key: "tabs.details.bullets", type: "checklist", label: "Details: bullet points", max: 8, help: "Shown with a tick. Up to 8." },
    { key: "tabs.materials", type: "richtext", label: "Materials", max: 4000 },
    { key: "tabs.size_fit", type: "richtext", label: "Size & Fit", max: 4000 },
    { key: "tabs.shipping_returns", type: "richtext", label: "Shipping & Returns", max: 4000 },
    { key: "trust.delivery", type: "text", label: "Trust row: delivery", max: 40 },
    { key: "trust.returns", type: "text", label: "Trust row: returns", max: 40 },
    { key: "trust.secure", type: "text", label: "Trust row: secure checkout", max: 40 },
    { key: "size_guide", type: "table", label: "Size guide", help: "Default garment measurements." },
    { key: "archive_banner", type: "image", label: "Archive banner", help: "Wide banner shown next to the tabs." },
    { key: "footer.wordmark", type: "text", label: "Footer wordmark", max: 24 },
    { key: "footer.copyright", type: "text", label: "Footer copyright", max: 80 },
  ],
  product: [
    {
      key: "badge", type: "select", label: "Badge",
      options: [
        { value: "auto", label: "Automatic (SALE if reduced, else NEW if new arrival)" },
        { value: "sale", label: "SALE" },
        { value: "new", label: "NEW" },
        { value: "none", label: "No badge" },
      ],
    },
    { key: "collection_label", type: "text", label: "Collection label", max: 40, help: "e.g. CORE COLLECTION. Empty uses the category name." },
    { key: "swatches", type: "swatchMap", label: "Colour swatches", optionGroup: "Colour", help: "One hex colour per Colour value." },
    { key: "tabs.details.intro", type: "textarea", label: "Details: intro", max: 400, inheritGroup: "tabs.details", inheritsFrom: "tabs.details.intro" },
    { key: "tabs.details.bullets", type: "checklist", label: "Details: bullet points", max: 8, inheritGroup: "tabs.details", inheritsFrom: "tabs.details.bullets" },
    { key: "tabs.materials", type: "richtext", label: "Materials", max: 4000, inheritGroup: "tabs.materials", inheritsFrom: "tabs.materials" },
    { key: "tabs.size_fit", type: "richtext", label: "Size & Fit", max: 4000, inheritGroup: "tabs.size_fit", inheritsFrom: "tabs.size_fit" },
    { key: "tabs.shipping_returns", type: "richtext", label: "Shipping & Returns", max: 4000, inheritGroup: "tabs.shipping_returns", inheritsFrom: "tabs.shipping_returns" },
    { key: "size_guide", type: "table", label: "Size guide", inheritGroup: "size_guide", inheritsFrom: "size_guide" },
    { key: "archive_banner", type: "image", label: "Archive banner", inheritGroup: "archive_banner", inheritsFrom: "archive_banner" },
    { key: "related", type: "productPicker", label: "You may also like", maxItems: 4, help: "Automatic uses the same category, newest first." },
  ],
}
