"use client";

import { STALL_WORDS, siteWords } from "@/lib/dashboard/siteWords";
import { DEFAULT_STALL_THEME_CATALOG, isCustomStallTheme, isVisibleInStallThemeShop } from "@/lib/stalls/themeShop";
import { applySectionFieldEdit } from "@/lib/themes/sampleClaims";
import React, { useContext, useEffect, useRef, useState, useCallback, useMemo, useReducer } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Briefcase,
  House,
  Mail,
  Package,
  User,
  Wrench,
  ShoppingCart,
  FileText,
  GripVertical,
  Image as ImageIcon,
  ListTree,
  Loader2,
  LayoutList,
  Lock,
  Monitor,
  Palette,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Undo2,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { AddPageDialog } from "./AddPageDialog";
import { OwnerPagePanel, type OwnerPagePanelHandle } from "./OwnerPagePanel";
import { normalizeOwnerPageRow, ownerPageTabs, themeOwnAddresses, type OwnerPageRow } from "@/lib/themes/ownerPageStarts";

import type { EditorPageType, ThemeDefinition, ResolvedThemeConfig } from "@/lib/themes/types";
import { getAllThemes, getThemeByCode, resolveThemeCode } from "@/lib/themes/registry";
import { buildDefaultThemeConfig } from "@/lib/themes/resolveThemeConfig";
import {
  filterSectionFieldsForPage,
  isSectionReorderable,
  normalizeSectionOrder,
  orderThemeSections,
} from "@/lib/themes/sectionOrder";
import { EDITOR_MESSAGE_TYPES, previewSourceState } from "@/lib/themes/editorPreviewBridge";
import { buildEditorDraftMessage } from "@/lib/themes/previewDraft";
import type { ThemeAccess } from "@/lib/billing/plans";
import { isThemeShownForPlan } from "@/lib/billing/plans";
import { planHasBlog } from "@/lib/blog/plan";
import { editorThemeAccess } from "@/lib/billing/themePlanRequirements";
import { isButtonToken } from "@/lib/themes/buttonColours";
import { PROJECTS_OPENED_EVENT } from "@/lib/theme-editor/manageProjects";
import { TokenFieldGroup, SingleColoursDisclosure, ColourTokenGroups } from "./ThemeFieldEditor";
import { NewsletterAwareSectionFieldGroup, NewsletterPreviewLockBadge } from "./NewsletterPlanContext";
import type { PickerProduct } from "./ProductPicker";
import { EditorSocialLinks } from "@/components/theme-editor/EditorSocialLinks";
import type { PickerCategory } from "@/lib/themes/catalogPicker";
import { StoreLogoLink, logoLabel } from "./StoreLogoLink";
import { isSitePlanName } from "@/lib/themes/siteMode";
import { ColorSetPicker } from "./ColorSetPicker";
import { StallLockedControls, StallLooksPanel, StallSettingsLink } from "./StallPlanEditor";
import { StallImageGuideProvider, type StallImageGuideContextValue } from "./StallImageSizeGuide";
import { STALL_PALETTE_RESETS, stallSectionForPlan, stallTokensForPlan } from "@/lib/stalls/editor";
import { getStallPlanLimits, getStallPlanTier } from "@/lib/stalls/plans";
import { useUnsavedChangesWarning } from "@/lib/dashboard/useUnsavedChangesWarning";
import { FirstVisitTour } from "./FirstVisitTour";
import { ThemeHelpTip } from "@/components/theme-editor/ThemeHelpTip";
import {
  createInitialEditorHistoryState,
  editorHistoryReducer,
  serializeSnapshot,
  type EditorSnapshot,
} from "@/lib/themes/useEditorHistory";
import { getThemeEditorHelp } from "@/lib/theme-editor/helpContent";

/** Help key for a part: its own id, then the id without a trailing _N (repeats). */
function resolveHelpTipKey(sectionId: string): string | null {
  for (const id of [sectionId, sectionId.replace(/_\d+$/, "")]) {
    const key = `section.${id}`;
    if (getThemeEditorHelp(key)) return key;
  }
  return null;
}
import { inferSectionZone } from "@/lib/themes/fieldFiltering";
import { shortPartLabel } from "@/lib/themes/partLabel";
import { ActiveStallContext } from "@/components/stalls/useActiveStall";

type EditorSwitchPage = EditorPageType;

const EDITOR_SWITCH_PAGES: { key: EditorSwitchPage; label: string; Icon: typeof House }[] = [
  { key: "home", label: "Home", Icon: House },
  { key: "product", label: "Product", Icon: Package },
  { key: "cart", label: "Cart", Icon: ShoppingCart },
];

const SITE_PAGE_ICONS: Partial<Record<EditorPageType, typeof House>> = {
  home: House,
  about: User,
  services: Wrench,
  work: Briefcase,
  contact: Mail,
  blog: FileText,
  product: Package,
  cart: ShoppingCart,
};

export interface ThemeEditorProps {
  storeId: string;
  mode: "admin" | "merchant";
  configEndpoint: string;
  uploadEndpoint: string;
  backHref?: string;
  backLabel?: string;
  storeName?: string;
  allowThemeSwitch?: boolean;
  /** Compact embedded mode for tabs (e.g. StoreThemeEditorTab) */
  embedded?: boolean;
  /** "studio" = full-screen three-pane editor (merchant). "stack" = the original stacked page. */
  layout?: "stack" | "studio";
}

const TOAST_OPTS = { position: "bottom-right" as const };

/** Theme parts that belong to the blog; hidden in the editor on plans without it (founder, 15 Dec 2026). */
const BLOG_PART_IDS: ReadonlySet<string> = new Set([
  "latest_posts",
  "journal_page",
  "blog_page",
  "blog_post_page",
  "painter_latest_posts",
  "local_service_latest_posts",
]);

interface ThemeDraftSnapshot {
  tokens: Record<string, unknown>;
  sections: Record<string, Record<string, unknown>>;
  sectionOrder: string[];
}

function cloneDraftSnapshot(snap: ThemeDraftSnapshot): ThemeDraftSnapshot {
  const sectionsCopy: Record<string, Record<string, unknown>> = {};
  for (const [k, v] of Object.entries(snap.sections)) {
    sectionsCopy[k] = { ...v };
  }
  return {
    tokens: { ...snap.tokens },
    sections: sectionsCopy,
    sectionOrder: [...snap.sectionOrder],
  };
}

/**
 * Diffs current tokens & sections against the theme's defaults, so the preview only gets what the
 * owner changed and still falls back to the theme for the rest.
 */
export function computeDraftPreviewOverrides(
  themeDef: ThemeDefinition | null,
  tokens: Record<string, unknown>,
  sections: Record<string, Record<string, unknown>>
): {
  tokenOverrides: Record<string, unknown>;
  sectionOverrides: Record<string, Record<string, unknown>>;
} {
  if (!themeDef) {
    return { tokenOverrides: tokens, sectionOverrides: sections };
  }
  const defaults = buildDefaultThemeConfig(themeDef);
  const tokenOverrides: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(tokens)) {
    if (JSON.stringify(v) !== JSON.stringify(defaults.tokens[k])) {
      tokenOverrides[k] = v;
    }
  }
  const sectionOverrides: Record<string, Record<string, unknown>> = {};
  for (const [secId, secVal] of Object.entries(sections)) {
    const defSec = defaults.sections[secId] || {};
    const diff: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(secVal || {})) {
      if (JSON.stringify(v) !== JSON.stringify(defSec[k])) {
        diff[k] = v;
      }
    }
    if (Object.keys(diff).length > 0) {
      sectionOverrides[secId] = diff;
    }
  }
  return { tokenOverrides, sectionOverrides };
}

export function ThemeEditor({
  storeId,
  mode,
  configEndpoint,
  uploadEndpoint,
  backHref,
  backLabel,
  storeName: initialStoreName,
  allowThemeSwitch = true,
  embedded = false,
  layout = "stack",
}: ThemeEditorProps) {
  const [loading, setLoading] = useState(true);
  // True when the config could not be loaded (or has no store address). The preview then shows a retry, never demo content.
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Edits to an owner page (Save page) are kept apart from the theme draft, so they get their own guard.
  const [ownerDirty, setOwnerDirty] = useState(false);
  const ownerPanelRef = useRef<OwnerPagePanelHandle>(null);
  const [pendingLeave, setPendingLeave] = useState<{ run: () => void; kind: "switch" | "publish" } | null>(null);
  // Part waiting for the Reset part confirm dialog (null when closed).
  const [resetPartId, setResetPartId] = useState<string | null>(null);
  // Discard draft confirm dialog (closed when false).
  const [discardOpen, setDiscardOpen] = useState(false);
  const [leaveSaving, setLeaveSaving] = useState(false);
  useUnsavedChangesWarning(dirty || ownerDirty);
  /** Runs `run` now, or asks first when the open page has edits that are not saved. */
  function guardOwnerEdits(run: () => void, kind: "switch" | "publish" = "switch") {
    if (ownerDirty) {
      setPendingLeave({ run, kind });
      return;
    }
    run();
  }

  const [storeName, setStoreName] = useState(initialStoreName || "");
  const [subdomain, setSubdomain] = useState<string>("");
  const [planSlug, setPlanSlug] = useState<string>("starter");
  // Per-theme access from the config GET (templates.required_subscription_plans),
  // the same rule the save route enforces.
  const [themeAccess, setThemeAccess] = useState<Record<string, ThemeAccess> | null>(null);
  const [headless, setHeadless] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string>("");

  const [validationErrors, setValidationErrors] = useState<
    { path: string; message: string }[]
  >([]);

  const [themeCode, setThemeCode] = useState("core");
  const [savedThemeCode, setSavedThemeCode] = useState<string | null>(null);
  const [confirmThemeSwitchOpen, setConfirmThemeSwitchOpen] = useState(false);
  const [themeDef, setThemeDef] = useState<ThemeDefinition | null>(null);
  const [tokens, setTokens] = useState<Record<string, unknown>>({});
  const [stallPreview, setStallPreview] = useState<Record<string, string> | null>(null);
  const [sections, setSections] = useState<Record<string, Record<string, unknown>>>({});
  const [sectionOrder, setSectionOrder] = useState<string[]>([]);
  const draftsByThemeRef = useRef<Record<string, ThemeDraftSnapshot>>({});
  const [categories, setCategories] = useState<PickerCategory[]>([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [products, setProducts] = useState<PickerProduct[]>([]);
  const [currency, setCurrency] = useState("GBP");
  // Owner product/category lookup and quick-create endpoints, next to the config endpoint (dashboard or admin).
  const productsEndpoint = `${configEndpoint}/products`;
  const categoriesEndpoint = `${configEndpoint}/categories`;
  const handleCategoryCreated = useCallback((created: PickerCategory) => {
    setCategories((prev) => {
      if (prev.some((c) => c.id === created.id)) return prev;
      return [...prev, created].sort((a, b) => a.name.localeCompare(b.name));
    });
    setPreviewNonce((n) => n + 1);
  }, []);
  const handleProductCreated = useCallback((created: PickerProduct) => {
    setProducts((prev) => (prev.some((p) => p.id === created.id) ? prev : [created, ...prev]));
    if (created.category_id) {
      setCategories((prev) =>
        prev.map((c) =>
          c.id === created.category_id
            ? { ...c, product_count: (c.product_count ?? 0) + 1 }
            : c
        )
      );
    }
    setPreviewNonce((n) => n + 1);
  }, []);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  // Phone (under lg) shows one pane at a time; desktop shows all three.
  const [mobilePane, setMobilePane] = useState<"parts" | "preview" | "settings">("parts");
  const [draggedSectionId, setDraggedSectionId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);
  // Studio layout: which part of the page is open on the right. null = Theme settings.
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  // Page switcher: which storefront page the preview shows and which parts are listed.
  const [editorPage, setEditorPage] = useState<EditorSwitchPage>("home");
  // Pages the owner made (Online Store > Pages). One of them can be open instead of a theme page.
  const [ownerPages, setOwnerPages] = useState<OwnerPageRow[]>([]);
  const [ownerPageId, setOwnerPageId] = useState<string | null>(null);
  const [ownerPagesError, setOwnerPagesError] = useState<string | null>(null);
  const [addPageOpen, setAddPageOpen] = useState(false);
  // Bumped after a page is saved so the preview frame loads the new content.
  const [previewNonce, setPreviewNonce] = useState(0);
  // Simple shows the main fields only; Advanced shows the rest (contract 1.3).
  // Where a click in the preview points: part, repeater row and field. Opens them in the settings panel.
  const [editorFocus, setEditorFocus] = useState<{ sectionId: string; repeaterKey?: string; blockIndex?: number; fieldKey?: string; nonce: number } | null>(null);
  // Undo / redo / discard. Pure reducer from lib/themes/useEditorHistory (contract 5.3).
  const [historyState, dispatchHistory] = useReducer(
    editorHistoryReducer,
    { themeCode: "", tokens: {}, sections: {}, sectionOrder: [], logoUrl: "" } as EditorSnapshot,
    createInitialEditorHistoryState
  );
  // Last loaded or saved state per theme, so Discard can go back to it.
  const savedByThemeRef = useRef<Record<string, EditorSnapshot>>({});
  const studioPreviewRef = useRef<HTMLIFrameElement | null>(null);

  // Preview bridge (EDITOR_CONTRACTS.md 2.2): a click in the preview selects the part on the right.
  // Same-origin only.
  useEffect(() => {
    if (layout !== "studio") return;
    let mobileSelectTimer: number | null = null;
    const clearMobileTimer = () => {
      if (mobileSelectTimer !== null) {
        window.clearTimeout(mobileSelectTimer);
        mobileSelectTimer = null;
      }
    };
    function onMessage(event: MessageEvent) {
      if (event.source !== studioPreviewRef.current?.contentWindow) return;
      if (event.origin !== window.location.origin) return;
      const data = event.data as {
        type?: unknown;
        payload?: {
          sectionId?: unknown;
          blockId?: unknown;
          repeaterKey?: unknown;
          blockIndex?: unknown;
          fieldKey?: unknown;
          value?: unknown;
        };
      } | null;
      if (!data) return;

      if (data.type === "pixeo:editor:editing") {
        clearMobileTimer();
        return;
      }

      if (data.type === "pixeo:editor:select") {
        const id = data.payload?.sectionId;
        if (typeof id === "string" && id.length > 0) {
          setSelectedSectionId(id);
          setEditorFocus({
            sectionId: id,
            repeaterKey: typeof data.payload?.repeaterKey === "string" ? data.payload.repeaterKey : undefined,
            blockIndex: typeof data.payload?.blockIndex === "number" ? data.payload.blockIndex : undefined,
            fieldKey: typeof data.payload?.fieldKey === "string" ? data.payload.fieldKey : undefined,
            nonce: Date.now(),
          });
          clearMobileTimer();
          if (typeof window !== "undefined" && window.innerWidth < 1024) {
            // If the user clicked a plain text field, wait briefly so a double-click
            // can start inline editing before switching mobile pane to Settings.
            if (typeof data.payload?.fieldKey === "string" && data.payload.fieldKey.length > 0) {
              mobileSelectTimer = window.setTimeout(() => {
                mobileSelectTimer = null;
                setMobilePane("settings");
              }, 280);
            } else {
              setMobilePane("settings");
            }
          }
        }
        return;
      }

      // Inline edit (EDITOR_CONTRACTS.md 2.2): plain text fields only. Repeater blocks are not handled yet.
      if (data.type === "pixeo:editor:inline-edit") {
        const { sectionId, repeaterKey, blockIndex, fieldKey, value } = data.payload ?? {};
        if (typeof sectionId !== "string" || typeof fieldKey !== "string") return;
        if (typeof value !== "string") return;
        const section = themeDef?.editableSections?.find((s) => s.id === sectionId);
        if (!section) return;

        if (typeof repeaterKey === "string") {
          // Repeater block: sections[sectionId][repeaterKey][blockIndex][fieldKey]
          const repField = section.fields.find((f) => f.key === repeaterKey && f.type === "repeater");
          if (!repField || !repField.itemFields?.some((f) => f.key === fieldKey)) return;
          if (typeof blockIndex !== "number" || !Number.isInteger(blockIndex)) return;
          setSections((prev) => {
            const current = prev[sectionId]?.[repeaterKey];
            const base = Array.isArray(current)
              ? current
              : Array.isArray(repField.defaultValue)
                ? repField.defaultValue
                : [];
            if (blockIndex < 0 || blockIndex >= base.length) return prev;
            const list = base.map((item) => ({ ...(item as Record<string, unknown>) }));
            list[blockIndex] = { ...list[blockIndex], [fieldKey]: value };
            return { ...prev, [sectionId]: { ...(prev[sectionId] || {}), [repeaterKey]: list } };
          });
        } else {
          // Plain text field on the section itself.
          if (!section.fields.some((f) => f.key === fieldKey)) return;
          setSections((prev) => ({
            ...prev,
            [sectionId]: { ...(prev[sectionId] || {}), [fieldKey]: value },
          }));
        }
        setSelectedSectionId(sectionId);
        setSaved(false);
        setDirty(true);
        setValidationErrors([]);
      }
    }
    window.addEventListener("message", onMessage);
    return () => {
      clearMobileTimer();
      window.removeEventListener("message", onMessage);
    };
  }, [layout, themeDef]);

  // Tell the preview which part is open, so it can outline it (also sent when the preview says it is ready).
  useEffect(() => {
    const win = studioPreviewRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      { type: "pixeo:editor:highlight", payload: { sectionId: selectedSectionId, blockId: null } },
      window.location.origin
    );
  }, [selectedSectionId]);

  const allThemes = getAllThemes();

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch(configEndpoint);
      if (!res.ok) {
        // Owners see only the plain error panel; the raw server text stays out of the UI.
        setLoadFailed(true);
        return;
      }
      const data = await res.json();
      const code = data.themeCode || "core";
      setThemeCode(code);
      setSavedThemeCode(code);

      if (data.storeName) setStoreName(data.storeName);
      if (typeof data.subdomain === "string") setSubdomain(data.subdomain);
      setLoadFailed(typeof data.subdomain !== "string" || data.subdomain.trim() === "");
      if (typeof data.planSlug === "string") setPlanSlug(data.planSlug);
      setHeadless(data.headless === true);
      if (data.themeAccess && typeof data.themeAccess === "object") {
        setThemeAccess(data.themeAccess as Record<string, ThemeAccess>);
      }
      if (typeof data.logoUrl === "string") setLogoUrl(data.logoUrl);
      if (Array.isArray(data.categories)) {
        setCategories(data.categories);
        setCategoriesLoaded(true);
      }
      if (Array.isArray(data.products)) setProducts(data.products);
      if (typeof data.currency === "string" && data.currency) setCurrency(data.currency);

      const def =
        (data.themeDefinition as ThemeDefinition | null) ??
        getThemeByCode(code) ??
        null;
      setThemeDef(def);

      const resolved = data.resolvedConfig as ResolvedThemeConfig | null;
      let loadedTokens: Record<string, unknown> = {};
      let loadedSections: Record<string, Record<string, unknown>> = {};
      if (resolved) {
        loadedTokens = resolved.tokens;
        loadedSections = resolved.sections;
      } else if (def) {
        const defaults = buildDefaultThemeConfig(def);
        loadedTokens = defaults.tokens;
        loadedSections = defaults.sections;
      }
      setTokens(loadedTokens);
      setSections(loadedSections);

      const loadedOrder = def ? normalizeSectionOrder(def, data.sectionOrder) : [];
      setSectionOrder(loadedOrder);
      savedByThemeRef.current[code] = {
        themeCode: code,
        tokens: loadedTokens,
        sections: loadedSections,
        sectionOrder: loadedOrder,
        logoUrl: typeof data.logoUrl === "string" ? data.logoUrl : "",
      };
      draftsByThemeRef.current = {
        [code]: cloneDraftSnapshot({
          tokens: loadedTokens,
          sections: loadedSections,
          sectionOrder: loadedOrder,
        }),
      };
      setDirty(false);
    } catch (err) {
      console.error(err);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [configEndpoint]);

  function retryLoad() {
    setLoadFailed(false);
    setLoading(true);
    void loadConfig();
  }

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const orderedSections = useMemo(() => {
    if (!themeDef) return [];
    return orderThemeSections(themeDef, sectionOrder);
  }, [themeDef, sectionOrder]);

  const activeOwnerSlug = ownerPageId ? ownerPages.find((p) => p.id === ownerPageId)?.slug : undefined;
  const activeSectionPage: EditorPageType =
    activeOwnerSlug === "blog" ? "blog" : ownerPageId ? "page" : editorPage;

  // Header and footer parts show on every page; page parts show on the pages they list.
  const visibleSections = useMemo(
    () =>
      orderedSections.filter(
        (s) =>
          // Blog parts (Latest posts, Blog page): not listed on a plan without the blog.
          !(mode === "merchant" && (BLOG_PART_IDS.has(String(s.id)) || BLOG_PART_IDS.has(String(s.type))) && !planHasBlog(planSlug)) &&
          ((s.zone ?? inferSectionZone(s)) !== "page" ||
            (s.pages ?? ["home"]).includes(activeSectionPage))
      ),
    [orderedSections, activeSectionPage, planSlug, mode]
  );

  // A website plan (no products) or a website-only theme is a website, so the editor says "website".
  const isWebsite = isSitePlanName(planSlug) || Boolean(themeDef?.websiteOnly);
  const isStall = Boolean(themeDef?.stallOnly);
  const rawBannerFocus = sections?.profile?.bannerFocus;
  const stallImageGuideValue: StallImageGuideContextValue | null = isStall
    ? {
        enabled: true,
        themeCode: themeDef?.code,
        bannerFocus:
          rawBannerFocus === "left" || rawBannerFocus === "center" || rawBannerFocus === "right"
            ? rawBannerFocus
            : "center",
      }
    : null;
  const upgradedStall = useContext(ActiveStallContext)?.upgraded === true;
  const w = isStall && !upgradedStall ? STALL_WORDS : siteWords(isWebsite);
  // A stall's plan decides what can be changed, whoever is editing. The save route checks the same rules.
  const stallFullLook = !isStall || getStallPlanLimits(planSlug).allowFullCustomisation;
  const { tokens: openTokens, locked: lockedTokens } = useMemo(
    () =>
      isStall
        ? stallTokensForPlan(themeDef?.editableTokens ?? [], planSlug)
        : { tokens: themeDef?.editableTokens ?? [], locked: [] },
    [isStall, themeDef, planSlug]
  );
  const sectionForPlan = (section: ThemeDefinition["editableSections"][number]) =>
    isStall ? stallSectionForPlan(section, planSlug) : { section, locked: [] };

  // A website has no Product or Cart page, so its tabs are the theme's own pages.
  const pageTabs = useMemo(
    () =>
      (themeDef?.websiteOnly || themeDef?.stallOnly) && themeDef.editorPages
        ? themeDef.editorPages
            .filter((p) => !(mode === "merchant" && p.key === "blog" && !planHasBlog(planSlug)))
            .map((p) => ({ key: p.key, label: p.label, Icon: SITE_PAGE_ICONS[p.key] ?? House }))
        : themeDef?.websiteOnly
          ? EDITOR_SWITCH_PAGES.filter((p) => p.key === "home")
          : EDITOR_SWITCH_PAGES,
    [themeDef, mode, planSlug]
  );

  // The parts list is grouped: header parts, this page's own parts, then footer parts.
  const partGroups = useMemo(() => {
    const zoneOf = (s: (typeof visibleSections)[number]) => s.zone ?? inferSectionZone(s);
    const pageLabel = pageTabs.find((p) => p.key === editorPage)?.label ?? "This";
    return [
      { key: "header", title: "Header", items: visibleSections.filter((s) => zoneOf(s) === "header") },
      { key: "page", title: isStall ? pageLabel : `${pageLabel} page`, items: visibleSections.filter((s) => zoneOf(s) === "page") },
      { key: "footer", title: "Footer", items: visibleSections.filter((s) => zoneOf(s) === "footer") },
    ];
  }, [visibleSections, pageTabs, editorPage, isStall]);

  const reorderableIds = useMemo(
    () => (stallFullLook ? orderedSections.filter(isSectionReorderable).map((s) => s.id) : []),
    [orderedSections, stallFullLook]
  );

  // The theme's own page addresses; an owner page never takes one of these tabs.
  const themePageSlugs = useMemo(
    () => themeOwnAddresses(pageTabs.map((p) => String(p.key))),
    [pageTabs]
  );
  const ownerTabs = useMemo(() => (isStall ? [] : ownerPageTabs(ownerPages, themePageSlugs.filter((s) => s !== "home"), { websiteMode: isWebsite })), [ownerPages, themePageSlugs, isWebsite, isStall]);
  const activeOwnerPage = ownerPageId ? ownerPages.find((p) => p.id === ownerPageId) ?? null : null;

  const loadOwnerPages = useCallback(async () => {
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/pages`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(json?.pages)) {
        setOwnerPagesError(json?.error || "We could not load your own pages.");
        return;
      }
      setOwnerPages((json.pages as OwnerPageRow[]).map(normalizeOwnerPageRow));
      setOwnerPagesError(null);
    } catch {
      setOwnerPagesError("We could not load your own pages. Check your connection.");
    }
  }, [storeId]);
  useEffect(() => {
    if (layout !== "studio") return;
    void loadOwnerPages();
  }, [layout, loadOwnerPages]);

  const selectedPreviewPage = useMemo(() => {
    if (!selectedSectionId) return null;
    return orderedSections.find((s) => s.id === selectedSectionId)?.previewPage ?? null;
  }, [orderedSections, selectedSectionId]);

  const computedPreviewUrl = useMemo(() => {
    try {
      const params = new URLSearchParams();
      // The draft itself goes by message, so typing never changes this address or reloads the preview.
      params.set("live", "1");
      if (subdomain) {
        params.set("store", subdomain);
      }
      // A website theme shows its own pages through `pf`; shops use the page switch (home, product, cart).
      if (activeOwnerPage) {
        params.set("page", "page");
        params.set("pageSlug", activeOwnerPage.slug);
        if (previewNonce > 0) params.set("v", String(previewNonce));
      } else if (selectedPreviewPage) {
        params.set(themeDef?.websiteOnly ? "pf" : "page", selectedPreviewPage);
      } else if (editorPage !== "home") params.set(themeDef?.websiteOnly ? "pf" : "page", editorPage);
      const qs = params.toString();
      return qs
        ? `/theme-preview/${encodeURIComponent(themeCode)}?${qs}`
        : `/theme-preview/${encodeURIComponent(themeCode)}`;
    } catch {
      return `/theme-preview/${encodeURIComponent(themeCode)}`;
    }
  }, [themeCode, themeDef, subdomain, editorPage, selectedPreviewPage, activeOwnerPage, previewNonce]);

  const draftMessage = useMemo(() => {
    // A locked button choice the owner is only trying: shown in the preview, never saved.
    const { tokenOverrides, sectionOverrides } = computeDraftPreviewOverrides(
      themeDef,
      stallPreview ? { ...tokens, ...stallPreview } : tokens,
      sections
    );
    const isDefaultOrder =
      !themeDef || JSON.stringify(sectionOrder) === JSON.stringify(normalizeSectionOrder(themeDef));
    return buildEditorDraftMessage({
      themeCode,
      tokens: tokenOverrides,
      sections: sectionOverrides,
      order: isDefaultOrder ? [] : sectionOrder,
      logoUrl: logoUrl.trim(),
    });
  }, [themeCode, themeDef, tokens, stallPreview, sections, sectionOrder, logoUrl]);

  // Show each edit in the preview straight away, without reloading it.
  useEffect(() => {
    if (loading) return;
    studioPreviewRef.current?.contentWindow?.postMessage(draftMessage, window.location.origin);
  }, [loading, draftMessage]);

  // After the owner opens Dashboard > Projects in another tab, reload the preview when they come back,
  // so new, hidden or reordered projects show without a manual reload. The draft is sent again when the preview is ready.
  useEffect(() => {
    let opened = false;
    const onOpened = () => {
      opened = true;
    };
    const refresh = () => {
      if (!opened || document.visibilityState === "hidden") return;
      opened = false;
      try {
        studioPreviewRef.current?.contentWindow?.location.reload();
      } catch {
        // A preview that cannot be reached is left as it is.
      }
    };
    window.addEventListener(PROJECTS_OPENED_EVENT, onOpened);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener(PROJECTS_OPENED_EVENT, onOpened);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  // A preview that has just started asks for the current draft and the open part.
  useEffect(() => {
    function onReady(event: MessageEvent) {
      const win = studioPreviewRef.current?.contentWindow;
      if (!win || event.source !== win || event.origin !== window.location.origin) return;
      if ((event.data as { type?: unknown } | null)?.type !== EDITOR_MESSAGE_TYPES.READY) return;
      win.postMessage(draftMessage, window.location.origin);
      win.postMessage(
        { type: EDITOR_MESSAGE_TYPES.HIGHLIGHT, payload: { sectionId: selectedSectionId, blockId: null } },
        window.location.origin
      );
    }
    window.addEventListener("message", onReady);
    return () => window.removeEventListener("message", onReady);
  }, [draftMessage, selectedSectionId]);

  const currentSnapshot = (): EditorSnapshot => ({ themeCode, tokens, sections, sectionOrder, logoUrl });

  // Record a history step once edits settle for 400 ms. A new theme starts a fresh history.
  useEffect(() => {
    if (loading || !themeDef) return;
    const snap = currentSnapshot();
    if (historyState.present.themeCode !== themeCode) {
      dispatchHistory({ type: "replaceAll", snapshot: snap });
      return;
    }
    const timer = window.setTimeout(() => dispatchHistory({ type: "push", snapshot: snap }), 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, themeDef, themeCode, tokens, sections, sectionOrder, logoUrl]);

  function applyHistorySnapshot(snap: EditorSnapshot) {
    setTokens(snap.tokens);
    setSections(snap.sections);
    setSectionOrder(snap.sectionOrder);
    setLogoUrl(snap.logoUrl);
    const saved = savedByThemeRef.current[snap.themeCode];
    setDirty(!saved || serializeSnapshot(snap) !== serializeSnapshot(saved));
    setSaved(false);
  }

  function stepHistory(kind: "undo" | "redo") {
    // Fold in any edit still waiting for its 400 ms step, then move one step.
    const pending = editorHistoryReducer(historyState, { type: "push", snapshot: currentSnapshot() });
    const next = editorHistoryReducer(pending, { type: kind });
    if (next.present === pending.present) return;
    dispatchHistory({ type: "push", snapshot: currentSnapshot() });
    dispatchHistory({ type: kind });
    applyHistorySnapshot(next.present);
  }

  function handleDiscard() {
    const saved = savedByThemeRef.current[themeCode];
    if (!saved) return;
    setDiscardOpen(true);
  }

  function discardDraft() {
    const saved = savedByThemeRef.current[themeCode];
    if (!saved) return;
    applyHistorySnapshot(saved);
    dispatchHistory({ type: "replaceAll", snapshot: saved });
    setValidationErrors([]);
  }

  // Ctrl+Z / Ctrl+Shift+Z in the studio, except inside text fields (they keep their own undo).
  useEffect(() => {
    if (layout !== "studio") return;
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      stepHistory(e.shiftKey ? "redo" : "undo");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, historyState, tokens, sections, sectionOrder, logoUrl]);

  // No preview URL until the real store is known, so the iframe never loads demo content.
  const previewState = previewSourceState({ loading, loadFailed, subdomain });
  const previewUrl = previewState === "ready" ? computedPreviewUrl : null;

  function renderPreviewPlaceholder(className: string) {
    if (previewState === "error") {
      return (
        <div
          role="alert"
          className={`${className} flex flex-col items-center justify-center gap-3 p-6 text-center`}
        >
          <AlertTriangle className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            We couldn&apos;t load your {w.site}. Please try again.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={retryLoad}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </Button>
        </div>
      );
    }
    return (
      <div
        role="status"
        className={`${className} flex flex-col items-center justify-center gap-3 p-6 text-center`}
      >
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Loading your {w.site} preview…</p>
      </div>
    );
  }

  function handleThemeSwitch(newCode: string) {
    // "portfolio" and "groundwork" are the same theme, so switching between them is a no-op.
    if (resolveThemeCode(newCode) === resolveThemeCode(themeCode)) return;
    const switchAccess = editorThemeAccess(themeAccess, planSlug, newCode, getThemeByCode(newCode)?.websiteOnly, savedThemeCode, headless);
    if (mode === "merchant" && !switchAccess.allowed) {
      const lockedDef = getThemeByCode(newCode);
      toast.error(
        switchAccess.requiredPlan
          ? `The ${lockedDef?.name || newCode} theme requires ${switchAccess.requiredPlan}.`
          : `The ${lockedDef?.name || newCode} theme is not included in your plan.`,
        TOAST_OPTS
      );
      return;
    }

    // Preserve the current theme's edits so switching A -> B -> A never wipes saved content
    draftsByThemeRef.current[themeCode] = cloneDraftSnapshot({
      tokens,
      sections,
      sectionOrder,
    });

    setThemeCode(newCode);
    const def = getThemeByCode(newCode) || null;
    setThemeDef(def);
    setValidationErrors([]);
    setSaved(false);
    setDirty(true);

    const existingDraft = draftsByThemeRef.current[newCode];
    if (existingDraft) {
      const restored = cloneDraftSnapshot(existingDraft);
      setTokens(restored.tokens);
      setSections(restored.sections);
      setSectionOrder(restored.sectionOrder);
    } else if (def) {
      const defaults = buildDefaultThemeConfig(def);
      setTokens(defaults.tokens);
      setSections(defaults.sections);
      setSectionOrder(normalizeSectionOrder(def));
    } else {
      setTokens({});
      setSections({});
      setSectionOrder([]);
    }
  }

  function updateToken(key: string, value: unknown) {
    setTokens((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
    setDirty(true);
    setValidationErrors([]);
  }

  function applyColorSet(next: Record<string, string>) {
    setTokens((prev) => ({ ...prev, ...next }));
    setSaved(false);
    setDirty(true);
    setValidationErrors([]);
  }

  function updateSectionField(sectionId: string, key: string, value: unknown) {
    // Changing words the owner had kept with "Use these words" drops that saved choice.
    setSections((prev) => ({
      ...prev,
      [sectionId]: applySectionFieldEdit(prev[sectionId], key, value),
    }));
    setSaved(false);
    setDirty(true);
    setValidationErrors([]);
  }

  function handleResetSection(sectionId: string) {
    if (!themeDef) return;
    const defaults = buildDefaultThemeConfig(themeDef);
    const defaultSection = defaults.sections[sectionId];
    if (!defaultSection) return;
    setSections((prev) => ({
      ...prev,
      [sectionId]: { ...defaultSection },
    }));
    setSaved(false);
    setDirty(true);
    setValidationErrors([]);
    const label = shortPartLabel(
      themeDef.editableSections.find((s) => s.id === sectionId)?.label || sectionId
    );
    toast.success(`Reset "${label}" to default. Click Publish changes to put it on your ${w.site}.`, TOAST_OPTS);
  }

  function moveBodySection(fromId: string, toId: string) {
    if (!themeDef || fromId === toId) return;
    const currentBody = [...reorderableIds];
    const fromIdx = currentBody.indexOf(fromId);
    const toIdx = currentBody.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = currentBody.splice(fromIdx, 1);
    currentBody.splice(toIdx, 0, moved);
    setSectionOrder(normalizeSectionOrder(themeDef, currentBody));
    setSaved(false);
    setDirty(true);
  }

  function shiftBodySection(sectionId: string, delta: -1 | 1) {
    if (!themeDef) return;
    const currentBody = [...reorderableIds];
    const idx = currentBody.indexOf(sectionId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= currentBody.length) return;
    const [moved] = currentBody.splice(idx, 1);
    currentBody.splice(targetIdx, 0, moved);
    setSectionOrder(normalizeSectionOrder(themeDef, currentBody));
    setSaved(false);
    setDirty(true);
  }

  function handleSaveClick() {
    // After a failed load the draft is only the default theme, so saving could overwrite the store.
    if (loadFailed || loading) return;
    guardOwnerEdits(publishAfterGuard, "publish");
  }

  function publishAfterGuard() {
    if (loadFailed || loading) return;
    if (savedThemeCode && themeCode !== savedThemeCode) {
      setConfirmThemeSwitchOpen(true);
      return;
    }
    void persistSave();
  }

  const tokenValuesWithDefaults: Record<string, unknown> = {
    ...Object.fromEntries(
      (themeDef?.editableTokens ?? []).map((t) => [t.key, t.defaultValue])
    ),
    ...tokens,
  };

  async function persistSave() {
    if (loadFailed || loading) return;
    setConfirmThemeSwitchOpen(false);
    setSaving(true);
    setValidationErrors([]);
    try {
      const res = await fetch(configEndpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          themeCode,
          tokens,
          sections,
          sectionOrder,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 422 && Array.isArray(data.details)) {
        setValidationErrors(data.details);
        const count = data.details.length;
        toast.error(
          `Could not publish. ${count} ${count === 1 ? "issue needs" : "issues need"} fixing first.`,
          TOAST_OPTS
        );
        return;
      }

      if (!res.ok) {
        toast.error(data.error || "Could not publish your changes. Please try again.", TOAST_OPTS);
        return;
      }

      setSavedThemeCode(themeCode);
      const savedSnap: EditorSnapshot = { themeCode, tokens, sections, sectionOrder, logoUrl };
      savedByThemeRef.current[themeCode] = savedSnap;
      dispatchHistory({ type: "markSaved", snapshot: savedSnap });
      draftsByThemeRef.current[themeCode] = cloneDraftSnapshot({
        tokens,
        sections,
        sectionOrder,
      });
      setSaved(true);
      setDirty(false);
      toast.success(`Published. Your ${w.site} is updated.`, TOAST_OPTS);
      window.setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error(err);
      toast.error(`We lost the connection, so we can't tell if your changes were published. Check your ${w.site}, then try again.`, TOAST_OPTS);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className={embedded ? "space-y-6" : "max-w-5xl mx-auto p-4 sm:p-6 space-y-6"}>
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          {/* The plan isn't loaded yet, so we can't know if this is a website or a store: say neither. */}
          Loading your preview…
        </p>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // Failed load: show only the top bar, the plain error and Try again.
  // No theme picker, logo upload, or Save, so nothing can overwrite the store.
  if (loadFailed) {
    return (
      <div
        className={
          embedded
            ? "flex min-h-[240px] items-center justify-center p-6"
            : "fixed inset-0 z-50 flex flex-col bg-background"
        }
        data-testid="shared-theme-editor"
        data-editor-mode={mode}
        data-store-id={storeId}
      >
        {!embedded && (
          <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-4">
            {backHref && (
              <Button variant="ghost" size="icon" asChild className="shrink-0">
                <Link href={backHref} data-own-back aria-label={backLabel || "Back"}>
                  <ArrowLeft className="h-5 w-5" />
                </Link>
              </Button>
            )}
            <p className="truncate text-sm font-semibold">Customise your theme</p>
          </header>
        )}
        <div className={embedded ? "w-full" : "flex flex-1 items-center justify-center p-6"}>
          {renderPreviewPlaceholder("min-h-[200px] rounded-md border bg-white")}
        </div>
      </div>
    );
  }

  // Both layouts need these: without them Discard, Reset part and a theme switch do nothing.
  const dialogs = (
    <>
      <AlertDialog
        open={resetPartId !== null}
        onOpenChange={(open) => {
          if (!open) setResetPartId(null);
        }}
      >
        <AlertDialogContent data-testid="reset-part-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Reset “{shortPartLabel(themeDef?.editableSections.find((s) => s.id === resetPartId)?.label || "this part")}” to the theme&apos;s default?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Your changes to this part will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my changes</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (resetPartId) handleResetSection(resetPartId);
                setResetPartId(null);
              }}
            >
              Reset part
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent data-testid="discard-draft-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              The editor goes back to the last published version of this {w.site}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my changes</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                discardDraft();
                setDiscardOpen(false);
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={confirmThemeSwitchOpen}
        onOpenChange={setConfirmThemeSwitchOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Switch {w.site} theme to {themeDef?.name || themeCode}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Saving will replace your {w.site}&apos;s current active theme and its saved customisations with{" "}
              {themeDef?.name || themeCode}. You can switch back in the editor before saving without losing your current edits.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void persistSave()}>
              Switch &amp; Save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  if (layout === "studio" && !embedded && themeDef) {
    // Parts that share a name get a muted second line: their own headline,
    // or "Name N" when they have no text, so a beginner can tell them apart.
    const labelTotals = new Map<string, number>();
    for (const s of orderedSections) labelTotals.set(s.label, (labelTotals.get(s.label) ?? 0) + 1);
    const labelSeen = new Map<string, number>();
    const partSubtitles: Record<string, string> = {};
    for (const s of orderedSections) {
      if ((labelTotals.get(s.label) ?? 0) < 2) continue;
      const n = (labelSeen.get(s.label) ?? 0) + 1;
      labelSeen.set(s.label, n);
      const values = sections[s.id] || {};
      // Keys the theme schemas use for a part's headline text.
      const text = ["heading", "overlayHeading", "title", "eyebrow"]
        .map((k) => values[k])
        .find((v): v is string => typeof v === "string" && v.trim() !== "");
      partSubtitles[s.id] = text ? text.trim() : `${s.label} ${n}`;
    }
    const activeSection =
      selectedSectionId === null
        ? null
        : orderedSections.find((s) => s.id === selectedSectionId) ?? null;

    return (
      <StallImageGuideProvider value={stallImageGuideValue}>
      <div
        className={`fixed inset-0 z-50 flex flex-col bg-background animate-in fade-in duration-200 ${isStall ? "pc-stall-editor" : ""}`}
        data-testid="shared-theme-editor"
        data-editor-mode={mode}
        data-store-id={storeId}
      >
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            {backHref && (
              <Button variant="ghost" size="icon" asChild className="shrink-0">
                <Link href={backHref} data-own-back aria-label={backLabel || "Back"}>
                  <ArrowLeft className="h-5 w-5" />
                </Link>
              </Button>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Customise your theme</p>
              <p className="truncate text-xs text-muted-foreground">
                {storeName ? `${storeName} · ` : ""}
                {themeDef.name}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => stepHistory("undo")}
              disabled={historyState.past.length === 0}
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              data-testid="theme-editor-undo"
            >
              <Undo2 className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => stepHistory("redo")}
              disabled={historyState.future.length === 0}
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              data-testid="theme-editor-redo"
            >
              <Redo2 className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              onClick={handleDiscard}
              disabled={!dirty || !savedByThemeRef.current[themeCode] || saving}
              title="Go back to the last published version"
              data-testid="theme-editor-discard"
            >
              <RotateCcw className="h-4 w-4 sm:mr-2" />
              <span className="sr-only sm:not-sr-only">Discard</span>
            </Button>
            {dirty && !saving && (
              <Badge variant="outline" className="hidden rounded text-[11px] sm:inline-flex">
                Unsaved changes
              </Badge>
            )}
            <Button onClick={handleSaveClick} disabled={saving} data-testid="theme-editor-save">
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving…
                </>
              ) : saved ? (
                <>
                  <Check className="mr-2 h-4 w-4" /> Saved
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" /> Publish changes
                </>
              )}
            </Button>
          </div>
        </header>

        {validationErrors.length > 0 && (
          <div className="shrink-0 border-b bg-red-50/60 px-4 py-2 text-xs text-red-800">
            <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" />
            {validationErrors.length} thing{validationErrors.length === 1 ? "" : "s"} need fixing before you can publish.
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          {/* Left: parts of the page */}
          <aside
            className={`w-full shrink-0 overflow-y-auto border-b p-3 lg:block lg:w-[300px] lg:border-b-0 lg:border-r ${
              mobilePane === "parts" ? "block" : "hidden"
            }`}
          >
            <div
              role="tablist"
              aria-label="Page to edit"
              className="mb-3 grid gap-1 rounded-md border p-1"
              style={{ gridTemplateColumns: `repeat(${Math.min(pageTabs.length + ownerTabs.length, 3)}, minmax(0, 1fr))` }}
              data-testid="theme-editor-page-switcher"
            >
              {pageTabs.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={editorPage === key && !activeOwnerPage}
                  onClick={() =>
                    guardOwnerEdits(() => {
                      setEditorPage(key);
                      setOwnerPageId(null);
                      setSelectedSectionId(null);
                    })
                  }
                  className={`flex flex-col items-center gap-0.5 rounded px-1 py-1.5 text-[13px] ${
                    editorPage === key && !activeOwnerPage
                      ? "bg-secondary font-semibold text-foreground"
                      : "text-foreground/80 hover:bg-muted/60"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
              {ownerTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={ownerPageId === tab.id}
                  data-testid={`owner-page-tab-${tab.slug}`}
                  onClick={() =>
                    guardOwnerEdits(() => {
                      setOwnerPageId(tab.id);
                      setSelectedSectionId(null);
                      setMobilePane("settings");
                    })
                  }
                  title={tab.hidden ? `${tab.label} (hidden from visitors)` : tab.label}
                  className={`flex flex-col items-center gap-0.5 rounded px-1 py-1.5 text-[13px] ${
                    ownerPageId === tab.id
                      ? "bg-secondary font-semibold text-foreground"
                      : "text-foreground/80 hover:bg-muted/60"
                  }`}
                >
                  {tab.hidden ? <EyeOff className="h-4 w-4" aria-hidden /> : <FileText className="h-4 w-4" aria-hidden />}
                  <span className="max-w-full truncate">{tab.label}</span>
                  {tab.hidden && <span className="sr-only">(hidden from visitors)</span>}
                </button>
              ))}
            </div>
            {!isStall && (
              <>
            <button
              type="button"
              data-testid="add-page-button"
              onClick={() => guardOwnerEdits(() => setAddPageOpen(true))}
              className="-mt-1.5 mb-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-dashed text-[13px] font-medium text-foreground/80 hover:bg-muted/60 hover:text-foreground"
            >
              <Plus className="h-4 w-4" />
              Add page
            </button>
            {ownerPagesError && (
              <p role="alert" className="-mt-1 mb-2 text-xs text-red-800">
                {ownerPagesError}{" "}
                <button type="button" className="underline" onClick={() => void loadOwnerPages()}>
                  Try again
                </button>
              </p>
            )}
              </>
            )}
            {/* Theme settings: the whole-site colours and fonts, always first. */}
            <div
              className={`group mb-2 flex h-10 items-center rounded-lg border ${
                selectedSectionId === null && !activeOwnerPage ? "border-foreground/15 bg-secondary" : "hover:bg-muted/60"
              }`}
              data-testid="theme-parts-theme-settings"
            >
              <button
                type="button"
                onClick={() =>
                  guardOwnerEdits(() => {
                    setOwnerPageId(null);
                    setSelectedSectionId(null);
                    setMobilePane("settings");
                  })
                }
                className={`flex h-full min-w-0 flex-1 items-center gap-2.5 px-3 text-left text-sm ${
                  selectedSectionId === null ? "font-semibold" : "font-medium"
                }`}
              >
                <Palette className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate">Theme settings</span>
              </button>
              <ThemeHelpTip
                tipKey="panel.theme_settings"
                themeCode={themeCode}
                className="mr-1 h-7 w-7 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
              />
            </div>
            {partGroups.map((group) =>
              group.items.length === 0 || activeOwnerPage ? null : (
                <div key={group.key} data-testid={`theme-parts-group-${group.key}`}>
                  <p className="px-2.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.title}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((section) => {
                      const sectionValues = sections[section.id] || {};
                      const isEnabled =
                        sectionValues.enabled !== undefined
                          ? Boolean(sectionValues.enabled)
                          : section.defaultEnabled !== false;
                      const showToggle = section.supportsToggle !== false;
                      const canReorder = isSectionReorderable(section) && reorderableIds.length > 1;
                      const bodyIndex = canReorder ? reorderableIds.indexOf(section.id) : -1;
                      const isFirstBody = bodyIndex === 0;
                      const isLastBody = bodyIndex !== -1 && bodyIndex === reorderableIds.length - 1;
                      const isSelected = selectedSectionId === section.id;
                      const helpKey = resolveHelpTipKey(section.id);
                      const name = shortPartLabel(section.label);
                      // Controls stay out of the way until the row is hovered, focused or open; touch screens always show them.
                      const reveal = isSelected
                        ? "flex"
                        : "hidden group-hover:flex group-focus-within:flex [@media(hover:none)]:flex";

                      return (
                        <li
                          key={section.id}
                          data-testid={`theme-section-${section.id}`}
                          className={`group flex min-h-9 items-center rounded-md ${
                            isSelected ? "bg-secondary" : "hover:bg-muted/60"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              guardOwnerEdits(() => {
                                setOwnerPageId(null);
                                setSelectedSectionId(section.id);
                                setMobilePane("settings");
                              })
                            }
                            title={section.label}
                            className={`flex min-h-9 min-w-0 flex-1 items-center py-1.5 pl-2.5 pr-1 text-left text-sm ${
                              isSelected ? "font-semibold" : ""
                            } ${isEnabled ? "text-foreground" : "text-muted-foreground"}`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate">{name}</span>
                              {partSubtitles[section.id] && (
                                <span className="block truncate text-xs font-normal text-muted-foreground">
                                  {partSubtitles[section.id]}
                                </span>
                              )}
                            </span>
                            {!isEnabled && <span className="sr-only"> (hidden)</span>}
                          </button>
                          <div className={`${reveal} shrink-0 items-center`}>
                            {helpKey ? (
                              <ThemeHelpTip
                                tipKey={helpKey}
                                themeCode={themeCode}
                                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                              />
                            ) : null}
                            {canReorder ? (
                              <>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                  disabled={isFirstBody}
                                  onClick={() => shiftBodySection(section.id, -1)}
                                  aria-label={`Move ${name} up`}
                                  title="Move up"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                  disabled={isLastBody}
                                  onClick={() => shiftBodySection(section.id, 1)}
                                  aria-label={`Move ${name} down`}
                                  title="Move down"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            ) : null}
                          </div>
                          {showToggle ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className={`mr-0.5 h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground ${
                                isEnabled ? reveal : "flex"
                              }`}
                              onClick={() => updateSectionField(section.id, "enabled", !isEnabled)}
                              aria-label={isEnabled ? `Hide ${name}` : `Show ${name}`}
                              title={isEnabled ? "Hide this part" : "Hidden. Click to show"}
                            >
                              {isEnabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                            </Button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )
            )}
            {!stallFullLook && (
              <div className="mt-4">
                <StallLockedControls
                  locked={[
                    { label: "Change the order", plan: "Plus" },
                    { label: "Rename a section", plan: "Plus" },
                  ]}
                />
              </div>
            )}
          </aside>

          {/* Middle: live preview */}
          <section
            className={`relative min-h-[420px] min-w-0 flex-1 flex-col bg-muted/30 ${
              mobilePane === "preview" ? "flex" : "hidden"
            } lg:flex`}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-background px-3 py-2">
              <p className="text-xs text-muted-foreground">Pick a part from the list or click it in the preview.</p>
              <NewsletterPreviewLockBadge
                show={orderedSections.find((s) => s.id === selectedSectionId)?.type === "newsletter"}
              />
              <div className="flex items-center gap-1 rounded-md border p-1">
                <Button
                  type="button"
                  variant={previewMode === "desktop" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setPreviewMode("desktop")}
                  className="h-7 px-2.5 text-xs"
                >
                  <Monitor className="mr-1.5 h-3.5 w-3.5" />
                  Desktop
                </Button>
                <Button
                  type="button"
                  variant={previewMode === "mobile" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setPreviewMode("mobile")}
                  className="h-7 px-2.5 text-xs"
                >
                  <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                  Phone
                </Button>
              </div>
            </div>
            <div className="flex min-h-0 flex-1 justify-center p-3 sm:p-4">
              {previewUrl ? (
                <iframe
                  ref={studioPreviewRef}
                  title="Theme draft preview"
                  src={previewUrl}
                  data-testid="theme-preview-iframe"
                  className={`h-full min-h-[560px] rounded-md border bg-white transition-all duration-200 ${
                    previewMode === "mobile" ? "w-full max-w-[390px]" : "w-full"
                  }`}
                />
              ) : (
                renderPreviewPlaceholder(
                  `h-full min-h-[560px] w-full rounded-md border bg-white ${
                    previewMode === "mobile" ? "max-w-[390px]" : ""
                  }`
                )
              )}
            </div>
            <FirstVisitTour words={w} />
          </section>

          {/* Right: settings for the one part you picked */}
          <aside
            className={`w-full shrink-0 border-t p-4 lg:block lg:w-[380px] lg:overflow-y-auto lg:border-l lg:border-t-0 ${
              mobilePane === "settings" ? "block" : "hidden"
            }`}
          >
            {activeOwnerPage ? (
              <OwnerPagePanel
                ref={ownerPanelRef}
                onDirtyChange={setOwnerDirty}
                storeId={storeId}
                page={activeOwnerPage}
                pageChoices={ownerPages.map((p) => ({ slug: p.slug, title: p.title }))}
                onSaved={(page) => {
                  setOwnerPages((list) => list.map((p) => (p.id === page.id ? { ...p, ...normalizeOwnerPageRow(page) } : p)));
                  setPreviewNonce((n) => n + 1);
                }}
                onDeleted={(id, menuNote) => {
                  setOwnerPages((list) => list.filter((p) => p.id !== id));
                  setOwnerPageId(null);
                  setOwnerDirty(false);
                  setMobilePane("parts");
                  if (menuNote) toast.error(`Page deleted, but its menu link is still there. ${menuNote}`);
                  else toast.success("Page deleted. Its menu link was removed too.");
                }}
              />
            ) : activeSection ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <h2 className="text-sm font-semibold" title={activeSection.label}>
                        {shortPartLabel(activeSection.label)}
                      </h2>
                      <ThemeHelpTip
                        tipKey={`section.${activeSection.id}`}
                        className="h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
                      />
                    </div>
                    {activeSection.description && (
                      <p className="mt-1 text-xs text-muted-foreground">{activeSection.description}</p>
                    )}
                  </div>
                </div>
                <NewsletterAwareSectionFieldGroup
                  key={`${activeSection.id}:${editorPage}`}
                  storeId={storeId}
                  section={filterSectionFieldsForPage(sectionForPlan(activeSection).section, editorPage)}
                  values={sections[activeSection.id] || {}}
                  categories={categories}
                  categoriesLoaded={categoriesLoaded}
                  products={products}
                  currency={currency}
                  productsEndpoint={productsEndpoint}
                  categoriesEndpoint={categoriesEndpoint}
                  onCategoryCreated={handleCategoryCreated}
                  onProductCreated={handleProductCreated}
                  uploadEndpoint={uploadEndpoint}
                  tokenValues={tokenValuesWithDefaults}
                  errorPaths={validationErrors.map((e) => e.path)}
                  focus={editorFocus}
                  themeCode={themeDef?.code || ""}
                  onChange={(key, val) => updateSectionField(activeSection.id, key, val)}
                />
                {isStall && (
                  <>
                    <StallLockedControls locked={sectionForPlan(activeSection).locked} />
                    {activeSection.id === "profile" && (
                      <div className="flex flex-wrap gap-x-4">
                        <StallSettingsLink href="/dashboard/stall/settings">Change name, location or words</StallSettingsLink>
                        <StallSettingsLink href="/dashboard/stall/social-icons">Change social icons</StallSettingsLink>
                      </div>
                    )}
                  </>
                )}
                {activeSection.id === "footer" && !isStall && (
                  <EditorSocialLinks storeId={storeId} siteWord={themeDef ? (isWebsite ? "website" : "store") : "site"} onSaved={() => setPreviewNonce((n) => n + 1)} />
                )}
                <div className="border-t pt-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2.5 text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => setResetPartId(activeSection.id)}
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Reset part
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div>
                  <div className="flex items-center gap-1">
                    <h2 className="text-sm font-semibold">Theme settings</h2>
                    <ThemeHelpTip
                      tipKey="panel.theme_settings"
                      className="h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
                    />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Colours and fonts used across the whole {w.site}.
                  </p>
                </div>
                {!isStall && (
                  <div className="space-y-1.5 rounded-lg border bg-background p-3">
                    <Label className="text-sm font-medium">{logoLabel(isWebsite)}</Label>
                    <StoreLogoLink logoUrl={logoUrl} isWebsite={isWebsite} />
                  </div>
                )}
                {themeDef.editableTokens && themeDef.editableTokens.length > 0 && (
                  <ColorSetPicker
                    key={themeCode}
                    presets={themeDef.brandingSpec?.colorPresets}
                    tokens={themeDef.editableTokens}
                    values={tokenValuesWithDefaults}
                    onApply={applyColorSet}
                    alsoReset={isStall ? STALL_PALETTE_RESETS : undefined}
                    canEditColours={stallFullLook}
                  />
                )}
                {themeDef.editableTokens && themeDef.editableTokens.length > 0 && (
                  <TokenFieldGroup
                    tokens={openTokens.filter((t) => t.type !== "color")}
                    values={tokens}
                    products={products}
                    uploadEndpoint={uploadEndpoint}
                    onChange={updateToken}
                    stallTier={isStall ? getStallPlanTier(planSlug) : undefined}
                    onStallPreview={setStallPreview}
                  />
                )}
                {openTokens.some((t) => t.type === "color") && (
                  <SingleColoursDisclosure count={openTokens.filter((t) => t.type === "color" && !isButtonToken(t.key)).length}>
                    <ColourTokenGroups
                      tokens={openTokens.filter((t) => t.type === "color")}
                      buttonLooks={themeDef.buttonLooks}
                      values={tokenValuesWithDefaults}
                      products={products}
                      uploadEndpoint={uploadEndpoint}
                      onChange={updateToken}
                    />
                  </SingleColoursDisclosure>
                )}
                {isStall && stallFullLook && (
                  <StallLooksPanel
                    key={`looks-${themeCode}`}
                    storeId={storeId}
                    themeCode={themeCode}
                    tokens={themeDef.editableTokens ?? []}
                    values={tokenValuesWithDefaults}
                    onApply={applyColorSet}
                  />
                )}
                <StallLockedControls locked={lockedTokens} />
              </div>
            )}
          </aside>
        </div>

        <AlertDialog
          open={pendingLeave !== null}
          onOpenChange={(o) => {
            if (!o && !leaveSaving) setPendingLeave(null);
          }}
        >
          <AlertDialogContent data-testid="owner-page-unsaved-dialog">
            <AlertDialogHeader>
              <AlertDialogTitle>Unsaved changes on “{activeOwnerPage?.title ?? "this page"}”</AlertDialogTitle>
              <AlertDialogDescription>
                {pendingLeave?.kind === "publish"
                  ? "Publish changes does not include edits to your own pages. They are saved with Save page, and they are not saved yet."
                  : "Your edits to this page are not saved yet. If you leave now, they are lost."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={leaveSaving}>Keep editing</AlertDialogCancel>
              {pendingLeave?.kind === "publish" ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={leaveSaving}
                  onClick={() => {
                    const run = pendingLeave.run;
                    // The page edits stay as they are, still unsaved. Only the theme goes out.
                    setPendingLeave(null);
                    run();
                  }}
                >
                  Publish without them
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={leaveSaving}
                  data-testid="owner-page-discard"
                  onClick={() => {
                    const run = pendingLeave?.run;
                    ownerPanelRef.current?.discard();
                    setOwnerDirty(false);
                    setPendingLeave(null);
                    run?.();
                  }}
                >
                  Discard changes
                </Button>
              )}
              <Button
                type="button"
                disabled={leaveSaving}
                data-testid="owner-page-save-and-continue"
                onClick={async () => {
                  const run = pendingLeave?.run;
                  setLeaveSaving(true);
                  const ok = (await ownerPanelRef.current?.save()) === true;
                  setLeaveSaving(false);
                  if (!ok) {
                    // The panel shows the reason. Stay here so nothing is lost.
                    setPendingLeave(null);
                    return;
                  }
                  setOwnerDirty(false);
                  setPendingLeave(null);
                  run?.();
                }}
              >
                {leaveSaving ? "Saving…" : "Save page and continue"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {dialogs}

        <AddPageDialog
          open={addPageOpen}
          onOpenChange={setAddPageOpen}
          storeId={storeId}
          blockedSlugs={themePageSlugs}
          siteWord={themeDef ? (isWebsite ? "website" : "store") : "site"}
          onCreated={(page, menuNote) => {
            setOwnerPages((list) => [...list.filter((p) => p.id !== page.id), normalizeOwnerPageRow(page)]);
            setOwnerPageId(page.id);
            setSelectedSectionId(null);
            setPreviewNonce((n) => n + 1);
            setMobilePane("settings");
            if (menuNote) toast.error(`${page.title} was created, but not added to the menu. ${menuNote}`);
            else toast.success(`${page.title} was created.`);
            void loadOwnerPages();
          }}
        />

        {/* Phone: one pane at a time, switched from this bar. */}
        <nav
          aria-label="Editor panes"
          className="grid shrink-0 grid-cols-3 border-t bg-background lg:hidden"
          data-testid="theme-editor-mobile-nav"
        >
          {(
            [
              { key: "parts", label: "Parts", Icon: LayoutList },
              { key: "preview", label: "Preview", Icon: Smartphone },
              { key: "settings", label: "Settings", Icon: SlidersHorizontal },
            ] as const
          ).map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setMobilePane(key)}
              aria-pressed={mobilePane === key}
              className={`flex flex-col items-center gap-0.5 py-2 text-xs ${
                mobilePane === key ? "font-semibold text-foreground" : "text-muted-foreground"
              }`}
            >
              <Icon className="h-5 w-5" />
              {label}
            </button>
          ))}
        </nav>
      </div>
      </StallImageGuideProvider>
    );
  }

  return (
    <StallImageGuideProvider value={stallImageGuideValue}>
    <div
      className={
        embedded
          ? "space-y-8 animate-in fade-in duration-300"
          : "max-w-5xl mx-auto pb-12 sm:pb-10 space-y-6 sm:space-y-8 animate-in fade-in duration-300"
      }
      data-testid="shared-theme-editor"
      data-editor-mode={mode}
      data-store-id={storeId}
    >
      {/* Sticky Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10 bg-background/95 backdrop-blur py-3 border-b">
        <div className="flex items-center gap-3 min-w-0">
          {!embedded && backHref && (
            <Button variant="ghost" size="icon" asChild className="shrink-0">
              <Link href={backHref} data-own-back aria-label={backLabel || "Back"}>
                <ArrowLeft className="h-5 w-5" />
              </Link>
            </Button>
          )}
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2 truncate">
              <Palette className="h-5 w-5 shrink-0 text-primary" />
              <span className="truncate">Theme Section Editor</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground truncate">
              {storeName ? `${storeName} · ` : ""}
              {mode === "admin" ? "Admin override access" : "Customise sections, imagery, and layout"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {dirty && !saving && (
            <Badge variant="outline" className="rounded text-[11px] hidden sm:inline-flex">
              Unsaved changes
            </Badge>
          )}
          <Button onClick={handleSaveClick} disabled={saving} data-testid="theme-editor-save">
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving…
              </>
            ) : saved ? (
              <>
                <Check className="mr-2 h-4 w-4" /> Saved
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" /> Save Changes
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Validation Errors */}
      {validationErrors.length > 0 && (
        <Card className="border-red-200 bg-red-50/40">
          <CardContent className="py-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-red-900">
                  Validation errors ({validationErrors.length})
                </p>
                {validationErrors.map((e, i) => (
                  <p key={i} className="text-xs text-red-700">
                    <code className="font-mono">{e.path}</code>: {e.message}
                  </p>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active Theme + Store Logo (single source of truth) */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Active Theme</CardTitle>
            <CardDescription>
              {allowThemeSwitch
                ? mode === "merchant"
                  ? "Switch between themes included in your plan"
                  : "Switch theme or edit the current theme's fields"
                : `Editing the ${w.site}'s currently active theme`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {allowThemeSwitch ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <Select value={themeCode} onValueChange={handleThemeSwitch}>
                  <SelectTrigger className="w-full sm:w-[260px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allThemes
                      // The owner sees only the lane their plan opens, plus the theme the site already uses.
                      .filter((t) => {
                        if (mode !== "merchant") return true;
                        if (t.code === themeCode || t.code === savedThemeCode) return true;
                        if (!isThemeShownForPlan(planSlug, t.code, t.websiteOnly, savedThemeCode, headless)) return false;
                        if (isCustomStallTheme(t.code)) {
                          const offer = DEFAULT_STALL_THEME_CATALOG[t.code.toLowerCase().trim()];
                          return offer ? isVisibleInStallThemeShop(offer, storeId) : false;
                        }
                        return true;
                      })
                      .map((t) => {
                      const access = editorThemeAccess(themeAccess, planSlug, t.code, t.websiteOnly, savedThemeCode, headless);
                      const locked = mode === "merchant" && !access.allowed;
                      return (
                        <SelectItem key={t.code} value={t.code} disabled={locked}>
                          <span className="flex items-center gap-1.5">
                            {locked && <Lock className="h-3 w-3 text-muted-foreground" />}
                            <span>
                              {t.name} (v{t.version})
                            </span>
                            {mode === "merchant" && t.code === savedThemeCode && (
                              <span className="text-[10px] text-muted-foreground">· Current</span>
                            )}
                            {locked && (
                              <span className="text-[10px] text-muted-foreground">
                                · {access.requiredPlan || "Upgrade"}
                              </span>
                            )}
                            {mode === "admin" && access.requiredPlan && (
                              <span className="text-[10px] text-muted-foreground">
                                · {access.requiredPlan}+
                              </span>
                            )}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                {mode === "admin" && (
                  <Badge variant="outline" className="font-mono">
                    {themeCode}
                  </Badge>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                {mode === "admin" && (
                  <Badge variant="outline" className="font-mono">
                    {themeCode}
                  </Badge>
                )}
                <span className="text-sm font-medium">
                  {themeDef?.name || themeCode}
                </span>
              </div>
            )}
            {themeDef?.description && (
              <p className="text-xs text-muted-foreground">{themeDef.description}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-primary" />
              {logoLabel(isWebsite)}
            </CardTitle>
            <CardDescription>
              Used in your header and footer. Change it in Brand and logo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StoreLogoLink logoUrl={logoUrl} isWebsite={isWebsite} />
          </CardContent>
        </Card>
      </div>

      {!themeDef ? (
        loadFailed ? (
          renderPreviewPlaceholder("min-h-[200px] rounded-md border bg-white")
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-sm text-muted-foreground">
                No schema definition found for theme <strong>{themeCode}</strong>.
              </p>
            </CardContent>
          </Card>
        )
      ) : (
        <>
          {/* Design Tokens */}
          {themeDef.editableTokens && themeDef.editableTokens.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Palette className="h-4 w-4 text-primary" />
                  Design Tokens
                </CardTitle>
                <CardDescription>
                  Global colours, typography, and site-wide variables
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <ColorSetPicker
                    key={themeCode}
                  presets={themeDef.brandingSpec?.colorPresets}
                  tokens={themeDef.editableTokens}
                  values={tokenValuesWithDefaults}
                  onApply={applyColorSet}
                  alsoReset={isStall ? STALL_PALETTE_RESETS : undefined}
                  canEditColours={stallFullLook}
                />
                <TokenFieldGroup
                  tokens={openTokens.filter((t) => t.type !== "color")}
                  values={tokens}
                  products={products}
                  uploadEndpoint={uploadEndpoint}
                  onChange={updateToken}
                  stallTier={isStall ? getStallPlanTier(planSlug) : undefined}
                  onStallPreview={setStallPreview}
                />
                {openTokens.some((t) => t.type === "color") && (
                  <SingleColoursDisclosure count={openTokens.filter((t) => t.type === "color" && !isButtonToken(t.key)).length}>
                    <ColourTokenGroups
                      tokens={openTokens.filter((t) => t.type === "color")}
                      buttonLooks={themeDef.buttonLooks}
                      values={tokenValuesWithDefaults}
                      products={products}
                      uploadEndpoint={uploadEndpoint}
                      onChange={updateToken}
                    />
                  </SingleColoursDisclosure>
                )}
                {isStall && stallFullLook && (
                  <StallLooksPanel
                    key={`looks-${themeCode}`}
                    storeId={storeId}
                    themeCode={themeCode}
                    tokens={themeDef.editableTokens ?? []}
                    values={tokenValuesWithDefaults}
                    onApply={applyColorSet}
                  />
                )}
                <StallLockedControls locked={lockedTokens} />
              </CardContent>
            </Card>
          )}

          <Separator />

          {/* Sections with drag-to-reorder */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <ListTree className="h-4 w-4 text-primary" />
                  Sections
                </h2>
                <p className="text-xs text-muted-foreground">
                  Drag body sections (or use the arrows) to change homepage order. Header and footer stay fixed.
                </p>
              </div>
              <Badge variant="secondary" className="text-xs">
                {orderedSections.length} sections
              </Badge>
            </div>

            <Accordion type="multiple" className="space-y-2.5">
              {orderedSections.map((section) => {
                const sectionValues = sections[section.id] || {};
                const isEnabled =
                  sectionValues.enabled !== undefined
                    ? Boolean(sectionValues.enabled)
                    : section.defaultEnabled !== false;
                const showToggle = section.supportsToggle !== false;
                const canReorder = stallFullLook && isSectionReorderable(section);
                const bodyIndex = canReorder ? reorderableIds.indexOf(section.id) : -1;
                const isFirstBody = bodyIndex === 0;
                const isLastBody =
                  bodyIndex !== -1 && bodyIndex === reorderableIds.length - 1;
                const isDropTarget =
                  dragOverSectionId === section.id && draggedSectionId !== section.id;

                return (
                  <AccordionItem
                    key={section.id}
                    value={section.id}
                    data-testid={`theme-section-${section.id}`}
                    draggable={canReorder}
                    onDragStart={(e) => {
                      if (!canReorder) return;
                      setDraggedSectionId(section.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", section.id);
                    }}
                    onDragOver={(e) => {
                      if (!canReorder || !draggedSectionId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dragOverSectionId !== section.id) {
                        setDragOverSectionId(section.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverSectionId === section.id) {
                        setDragOverSectionId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const sourceId =
                        draggedSectionId || e.dataTransfer.getData("text/plain");
                      setDraggedSectionId(null);
                      setDragOverSectionId(null);
                      if (canReorder && sourceId && sourceId !== section.id) {
                        moveBodySection(sourceId, section.id);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedSectionId(null);
                      setDragOverSectionId(null);
                    }}
                    className={`border rounded-xl bg-card overflow-hidden transition-all ${
                      isDropTarget ? "ring-2 ring-primary border-primary" : ""
                    } ${draggedSectionId === section.id ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-center">
                      {canReorder ? (
                        <div className="flex items-center gap-0.5 pl-2.5 pr-1 shrink-0">
                          <div
                            className="p-1.5 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground"
                            title="Drag to reorder section"
                            aria-label={`Drag ${section.label} to reorder`}
                          >
                            <GripVertical className="h-4 w-4" />
                          </div>
                          {reorderableIds.length > 1 && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                disabled={isFirstBody}
                                onClick={() => shiftBodySection(section.id, -1)}
                                aria-label={`Move ${section.label} up`}
                                title="Move up"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                disabled={isLastBody}
                                onClick={() => shiftBodySection(section.id, 1)}
                                aria-label={`Move ${section.label} down`}
                                title="Move down"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      ) : null}

                      <div className="flex-1 min-w-0">
                        <AccordionTrigger
                          className={`w-full py-4 pr-4 text-sm font-semibold hover:no-underline ${
                            canReorder ? "pl-2" : "pl-4"
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 text-left">
                            {mode === "admin" && (
                              <Badge
                                variant="secondary"
                                className="text-[10px] font-mono px-1.5 h-5"
                              >
                                {section.type}
                              </Badge>
                            )}
                            <span>{section.label}</span>
                            {showToggle && !isEnabled && (
                              <Badge
                                variant="outline"
                                className="text-[10px] text-muted-foreground h-5"
                              >
                                Hidden
                              </Badge>
                            )}
                          </div>
                        </AccordionTrigger>
                      </div>
                    </div>

                    <AccordionContent className="px-4 sm:px-5 pt-0 pb-5 border-t bg-muted/5">
                      <div className="pt-4 space-y-4">
                        {section.type === "announcement_bar" &&
                          isEnabled &&
                          !String(
                            sectionValues.text ?? sectionValues.title ?? ""
                          ).trim() && (
                            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                              Add announcement text to show the bar on your {w.site}.
                            </p>
                          )}

                        {section.type === "header" && !isStall && (
                          <div className="space-y-1.5 rounded-lg border bg-background p-3">
                            <Label className="text-sm font-medium">
                              Header &amp; Footer Logo
                            </Label>
                            <StoreLogoLink logoUrl={logoUrl} isWebsite={isWebsite} />
                          </div>
                        )}

                        <NewsletterAwareSectionFieldGroup
                          section={sectionForPlan(section).section}
                          storeId={storeId}
                          values={sectionValues}
                          categories={categories}
                          categoriesLoaded={categoriesLoaded}
                          products={products}
                          currency={currency}
                          productsEndpoint={productsEndpoint}
                          categoriesEndpoint={categoriesEndpoint}
                          onCategoryCreated={handleCategoryCreated}
                          onProductCreated={handleProductCreated}
                          uploadEndpoint={uploadEndpoint}
                          tokenValues={tokenValuesWithDefaults}
                          themeCode={themeDef?.code || ""}
                          onReset={() => handleResetSection(section.id)}
                          errorPaths={validationErrors.map((e) => e.path)}
                          focus={editorFocus}
                          onChange={(key, val) =>
                            updateSectionField(section.id, key, val)
                          }
                        />

                        {isStall && <StallLockedControls locked={sectionForPlan(section).locked} />}
                        {section.id === "footer" && !isStall && (
                          <EditorSocialLinks storeId={storeId} siteWord={themeDef ? (isWebsite ? "website" : "store") : "site"} onSaved={() => setPreviewNonce((n) => n + 1)} />
                        )}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          </div>

          {!embedded && (
            <>
              <Separator />

              {/* Live Draft Preview */}
              <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Eye className="h-4 w-4 text-primary" />
                      Live Draft Preview
                    </CardTitle>
                    <CardDescription>
                      Reflects unsaved token, section, image, and order changes before saving
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1 rounded-md border p-1 self-start sm:self-auto">
                    <Button
                      type="button"
                      variant={previewMode === "desktop" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setPreviewMode("desktop")}
                      className="h-7 px-2.5 text-xs"
                    >
                      <Monitor className="mr-1.5 h-3.5 w-3.5" />
                      Desktop
                    </Button>
                    <Button
                      type="button"
                      variant={previewMode === "mobile" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setPreviewMode("mobile")}
                      className="h-7 px-2.5 text-xs"
                    >
                      <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                      Phone
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex justify-center bg-muted/30 p-3 sm:p-4 rounded-b-lg">
                  {previewUrl ? (
                    <iframe
                      ref={studioPreviewRef}
                      title="Theme draft preview"
                      src={previewUrl}
                      data-testid="theme-preview-iframe"
                      className={`border rounded-md bg-white transition-all duration-200 ${
                        previewMode === "mobile"
                          ? "w-full max-w-[390px] h-[720px]"
                          : "w-full h-[720px]"
                      }`}
                    />
                  ) : (
                    renderPreviewPlaceholder(
                      `border rounded-md bg-white h-[720px] ${
                        previewMode === "mobile" ? "w-full max-w-[390px]" : "w-full"
                      }`
                    )
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </>
      )}
      {dialogs}
    </div>
    </StallImageGuideProvider>
  );
}
