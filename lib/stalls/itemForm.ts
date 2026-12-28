/**
 * What the Add item and Edit item form reads from a saved item and what it sends back.
 * Kept apart from the form itself, so a test can open and save an item exactly as a seller does.
 */
import { EMPTY_VARIANTS, type VariantsState } from "@/components/dashboard/products/variantsData";
import { splitCategorySelection, type StallCategoryNode } from "@/lib/stalls/categories";
import { STALL_ITEM_CONDITIONS } from "@/lib/stalls/itemInput";
import {
  matchPresetCategory,
  readStallItemFacts,
  readStallPreset,
  STALL_PRESET_CONFIG,
  type StallItemFact,
  type StallItemPreset,
} from "@/lib/stalls/itemPresets";
import type { StallPlanLimits } from "@/lib/stalls/plans";
import { stallVariantsFromItem, stallVariantsPayload } from "@/lib/stalls/variantForm";

/** One row from GET /api/dashboard/stores/[id]/stall-items. */
export interface StallSavedItem {
  id: string;
  name: string;
  price: number;
  compare_at_price: number | null;
  category: string | null;
  category_id?: string | null;
  description: string | null;
  care_notes?: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  stock: number;
  status: string;
  condition: string | null;
  size_label: string | null;
  sizes: string[] | null;
  colors: string[] | null;
  item_type: string | null;
  one_of_one: boolean | null;
  accept_offers: boolean | null;
  pinned: boolean | null;
  postage_price: number | null;
  postage_service: string | null;
  free_postage?: boolean | null;
  item_preset?: string | null;
  item_facts?: StallItemFact[] | null;
  item_option_photos?: unknown;
  created_at?: string | null;
  product_option_groups?: Parameters<typeof stallVariantsFromItem>[0] extends infer R ? (R extends { product_option_groups?: infer G } ? G : never) : never;
  product_variants?: Array<{ id: string; price: number | null; stock: number | null; image_url: string | null; active?: boolean | null }> | null;
}

export interface StallItemFormValues {
  preset: StallItemPreset;
  /** Brand, Model and other short facts, by label. */
  facts: Record<string, string>;
  /** "Comes in more than one colour or size". Off keeps `variants` here, so switching back loses nothing. */
  multi: boolean;
  variants: VariantsState;
  photos: string[];
  title: string;
  price: string;
  was: string;
  now: string;
  category: string;
  subcategoryId: string;
  newCategory: string;
  description: string;
  careNotes: string;
  itemType: "physical" | "digital";
  condition: string;
  size: string;
  quantity: string;
  oneOfOne: boolean;
  postage: string;
  postageService: string;
  freePostage: boolean;
  acceptOffers: boolean;
  pinned: boolean;
}

/** "+ New category" in the list. */
export const NEW_CATEGORY = "__new__";
/** "Create Clothing": made only when the item is saved. */
export const PRESET_CATEGORY = "__preset__";

export const EMPTY_ITEM_FORM: StallItemFormValues = {
  preset: "custom",
  facts: {},
  multi: false,
  variants: EMPTY_VARIANTS,
  photos: [],
  title: "",
  price: "",
  was: "",
  now: "",
  category: "",
  subcategoryId: "",
  newCategory: "",
  description: "",
  careNotes: "",
  itemType: "physical",
  condition: "",
  size: "",
  quantity: "1",
  oneOfOne: true,
  postage: "",
  postageService: "",
  freePostage: false,
  acceptOffers: true,
  pinned: false,
};

export function stallItemFormFromSaved(item: StallSavedItem, categoryTree: StallCategoryNode[]): StallItemFormValues {
  const price = Number(item.price);
  const old = Number(item.compare_at_price) || 0;
  const onSale = old > price;
  const pounds = (n: number) => n.toFixed(2);
  const variants = stallVariantsFromItem(item).state;
  const { mainId, subId } = splitCategorySelection(item.category_id, item.category, categoryTree);
  const main = mainId ? categoryTree.find((n) => n.id === mainId)?.name : undefined;
  return {
    preset: readStallPreset(item.item_preset) ?? "custom",
    facts: Object.fromEntries(readStallItemFacts(item.item_facts).map((f) => [f.label, f.value])),
    multi: variants.groups.length > 0,
    variants,
    photos: item.image_urls?.length ? item.image_urls : item.image_url ? [item.image_url] : [],
    title: item.name,
    price: pounds(onSale ? old : price),
    was: onSale ? pounds(old) : "",
    now: onSale ? pounds(price) : "",
    category: main ?? item.category ?? "",
    subcategoryId: main ? subId : "",
    newCategory: "",
    description: item.description ?? "",
    careNotes: item.care_notes ?? "",
    itemType: item.item_type === "digital" ? "digital" : "physical",
    condition: item.condition ?? "",
    size: item.size_label ?? "",
    quantity: String(item.stock),
    oneOfOne: item.one_of_one === true,
    postage: pounds(Number(item.postage_price) || 0),
    postageService: item.postage_service ?? "",
    freePostage: item.free_postage === true,
    acceptOffers: item.accept_offers !== false,
    pinned: item.pinned === true,
  };
}

/** Reads "£1,200.50", "$12" or "12,50" (how some phone keyboards type a decimal). */
export function readPounds(raw: string): number {
  const clean = raw.replace(/[£$€\s]/g, "").replace(/,(\d{1,2})$/, ".$1").replace(/,/g, "");
  const n = Number(clean);
  return clean && Number.isFinite(n) && n > 0 ? n : 0;
}

const moneyOrNull = (raw: string) => (raw.trim() ? readPounds(raw) || raw.trim() : null);

/** The conditions to choose from. An item that already has another one, such as "New in", keeps it. */
export function stallConditionChoices(saved: string | null | undefined): string[] {
  const own = saved?.trim();
  return own && !(STALL_ITEM_CONDITIONS as readonly string[]).includes(own)
    ? [own, ...STALL_ITEM_CONDITIONS]
    : [...STALL_ITEM_CONDITIONS];
}

interface ItemFormContext {
  item?: StallSavedItem;
  limits: StallPlanLimits;
  categoryTree: StallCategoryNode[];
  categories: string[];
}

/** What the current form values mean, for the screen and for the save. */
export function readStallItemForm(form: StallItemFormValues, { item, limits, categoryTree, categories }: ItemFormContext) {
  const preset = STALL_PRESET_CONFIG[form.preset];
  const saved = stallVariantsFromItem(item);
  // An old item keeps its plain size and colour lists until the seller gives them stock.
  const untouchedOldLists = form.multi && saved.legacy && JSON.stringify(saved.state) === JSON.stringify(form.variants);
  const multi = limits.allowOptions && form.multi;
  const hasOptions = multi && form.variants.groups.length > 0;
  const stockPerOption = multi && !untouchedOldLists;
  const optionNames = new Set(hasOptions ? form.variants.groups.map((g) => g.name.trim().toLowerCase()) : []);
  // Fields the preset asks for, plus anything already filled in, so switching never hides what was typed.
  const allFacts = [
    ...new Set([...preset.facts, ...Object.keys(form.facts).filter((label) => form.facts[label]?.trim())]),
  ];
  const factLabels = allFacts.filter((label) => !optionNames.has(label.toLowerCase()));
  // Plain lists that stay as they are keep the facts next to them too, such as "Size: S".
  const savedFacts = untouchedOldLists ? allFacts : factLabels;
  const sizeBelow = optionNames.has(preset.sizeLabel.toLowerCase());
  const presetCategory = matchPresetCategory(form.preset, categoryTree.length > 0 ? categoryTree : categories.map((name) => ({ name })));
  const canCreatePreset = Boolean(preset.category) && !presetCategory;
  const addingCategory = form.category === NEW_CATEGORY;
  const creatingPreset = form.category === PRESET_CATEGORY && canCreatePreset;
  const selectedMainNode = categoryTree.find((n) => n.name === form.category || n.id === form.category) ?? null;
  const selectedSubNode =
    selectedMainNode && form.subcategoryId
      ? selectedMainNode.children.find((c) => c.id === form.subcategoryId) ?? null
      : null;
  return {
    preset,
    saved,
    untouchedOldLists,
    multi,
    stockPerOption,
    factLabels,
    savedFacts,
    sizeBelow,
    canCreatePreset,
    addingCategory,
    creatingPreset,
    selectedMainNode,
    selectedSubNode,
  };
}

/** The body of the save request. */
export function stallItemPayload(form: StallItemFormValues, status: "active" | "draft", context: ItemFormContext) {
  const { item, limits } = context;
  const digital = form.itemType === "digital";
  const {
    preset,
    untouchedOldLists,
    multi,
    stockPerOption,
    savedFacts,
    sizeBelow,
    addingCategory,
    creatingPreset,
    selectedMainNode,
    selectedSubNode,
  } = readStallItemForm(form, context);
  const oldList = (name: string) =>
    untouchedOldLists ? form.variants.groups.find((g) => g.name === name)?.values.map((v) => v.value) ?? [] : [];
  return {
    itemId: item?.id,
    title: form.title,
    price: moneyOrNull(form.price),
    compareAtPrice: limits.allowSalePrice ? moneyOrNull(form.was) : null,
    salePrice: limits.allowSalePrice ? moneyOrNull(form.now) : null,
    category: creatingPreset ? preset.category : addingCategory ? form.newCategory : selectedSubNode?.name ?? selectedMainNode?.name ?? form.category,
    categoryId: creatingPreset || addingCategory ? null : selectedSubNode?.id ?? selectedMainNode?.id ?? null,
    description: form.description,
    careNotes: digital ? "" : form.careNotes,
    photos: form.photos,
    itemType: form.itemType,
    condition: form.condition,
    preset: form.preset,
    facts: savedFacts.map((label) => ({ label, value: form.facts[label] ?? "" })),
    size: sizeBelow && stockPerOption ? "" : form.size,
    quantity: Number(form.quantity),
    oneOfOne: form.oneOfOne && !stockPerOption,
    postagePrice: moneyOrNull(form.postage),
    postageService: form.postageService,
    // Not sent on a plan without the offer: what was saved stays.
    ...(limits.freePostageRules ? { freePostage: !digital && form.freePostage } : {}),
    // None of these is sent on a plan without options: what was saved stays.
    ...(limits.allowOptions ? { sizeOptions: oldList("Size"), colourOptions: oldList("Colour") } : {}),
    ...(limits.allowOptions && !untouchedOldLists ? { variants: stallVariantsPayload(multi ? form.variants : EMPTY_VARIANTS) } : {}),
    acceptOffers: form.acceptOffers,
    pinned: limits.maxPinnedItems > 0 && form.pinned,
    status,
  };
}
