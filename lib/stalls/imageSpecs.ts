/**
 * Real rendered image dimensions, aspect ratios, upload caps, and crop metadata
 * for every PixeoCommerce Stall upload slot.
 *
 * Every pixel dimension here is derived directly from:
 *  - components/themes/stall-kit/stall.css (container max-width 1184px - 48px = 1136px desktop; 390px - 32px = 358px phone)
 *  - themes/mochi-cat/mochi-cat.css
 *  - themes/editorial-lookbook/editorial-lookbook.css
 *  - components/stalls/StallPhotos.tsx (PHOTO_MAX_WIDTH = 1600, /api/upload)
 *  - components/theme-editor/imageResize.ts (logo 1000px, mobile 1080px, banner 1920px; 25 MB raw / 4 MB uploaded)
 *  - lib/themes/themeAssetUpload.ts (PNG/JPEG/WebP only, 4 MB server cap)
 */

export type StallImageSlotId =
  | "banner"
  | "pageBackground"
  | "sectionBackground"
  | "avatar"
  | "pinnedItem"
  | "itemPhoto"
  | "itemAltPhoto"
  | "embedCover";

export type StallBannerFocus = "left" | "center" | "right";

export interface StallCropFrame {
  /** Frame label shown in diagram legend. */
  label: string;
  /** Rendered desktop box width × height (px). */
  desktopWidth: number;
  desktopHeight: number;
  /** Rendered 390px phone box width × height (px). */
  mobileWidth: number;
  mobileHeight: number;
  /** True when the image uses left/center/right focus on phones (bannerImage). */
  supportsFocus?: boolean;
  /** Optional text safe-zone rectangle as percentages of the desktop frame. */
  safeZone?: { leftPct: number; topPct: number; widthPct: number; heightPct: number; label: string };
}

export interface StallImageSpec {
  id: StallImageSlotId;
  /** Human-readable slot name in plain "stall" wording. */
  label: string;
  /** Recommended upload dimensions in pixels. */
  recommendedWidth: number;
  recommendedHeight: number;
  /** Minimum pixel dimensions before warning the seller it may look blurry. */
  minWidth: number;
  minHeight: number;
  /** Aspect ratio label (e.g. "3.1:1" or "1:1 square"). */
  aspectLabel: string;
  /** Target width / height ratio. */
  targetRatio: number;
  /** Acceptable width / height range before warning about heavy cropping. */
  minRatio: number;
  maxRatio: number;
  /** Accepted file formats shown to sellers. */
  formats: string;
  /** Max original file size & max uploaded size after auto-resize. */
  maxFileSize: string;
  /** Short plain-English note on how the stall crops or fits this image. */
  cropNote: string;
  /** Present when we render a to-scale desktop vs phone crop outline SVG. */
  cropDiagram?: StallCropFrame;
}

export const STALL_IMAGE_SPECS: Record<StallImageSlotId, StallImageSpec> = {
  banner: {
    id: "banner",
    label: "Stall banner",
    recommendedWidth: 1600,
    recommendedHeight: 520,
    minWidth: 1136,
    minHeight: 362,
    aspectLabel: "3.1:1 wide",
    targetRatio: 1136 / 362,
    minRatio: 2.0,
    maxRatio: 4.5,
    formats: "PNG, JPEG, WebP",
    maxFileSize: "25 MB input (auto-resized to 1920 px, max 4 MB uploaded)",
    cropNote:
      "Desktop shows 1136 × 362 px (centre crop). Phones (390 px) show 358 × 208 px using your Photo position setting (left, middle or right).",
    cropDiagram: {
      label: "Banner crop",
      desktopWidth: 1136,
      desktopHeight: 362,
      mobileWidth: 358,
      mobileHeight: 208,
      supportsFocus: true,
      safeZone: {
        leftPct: 5,
        topPct: 22,
        widthPct: 52,
        heightPct: 56,
        label: "Text safe zone",
      },
    },
  },
  pageBackground: {
    id: "pageBackground",
    label: "Stall background",
    recommendedWidth: 1920,
    recommendedHeight: 1200,
    minWidth: 1200,
    minHeight: 750,
    aspectLabel: "16:10 landscape",
    targetRatio: 16 / 10,
    minRatio: 1.15,
    maxRatio: 2.2,
    formats: "PNG, JPEG, WebP",
    maxFileSize: "25 MB input (auto-resized to 1920 px, max 4 MB uploaded)",
    cropNote:
      "Fills the full-viewport background layer (.pc-stall-bg-photo) behind a 78% surface tint so stall text stays readable. Phones (390 × 844) only show the middle strip, so keep the focal point centred.",
    cropDiagram: {
      label: "Background crop",
      desktopWidth: 1440,
      desktopHeight: 900,
      mobileWidth: 390,
      mobileHeight: 844,
    },
  },
  sectionBackground: {
    id: "sectionBackground",
    label: "Section background",
    recommendedWidth: 1600,
    recommendedHeight: 900,
    minWidth: 1000,
    minHeight: 500,
    aspectLabel: "16:9 landscape",
    targetRatio: 16 / 9,
    minRatio: 1.2,
    maxRatio: 3.0,
    formats: "PNG, JPEG, WebP",
    maxFileSize: "25 MB input (auto-resized to 1920 px, max 4 MB uploaded)",
    cropNote:
      "Fills the section card from the centre with a colour tint over it so text stays readable.",
    cropDiagram: {
      label: "Section crop",
      desktopWidth: 1136,
      desktopHeight: 460,
      mobileWidth: 358,
      mobileHeight: 460,
    },
  },
  avatar: {
    id: "avatar",
    label: "Profile photo",
    recommendedWidth: 400,
    recommendedHeight: 400,
    minWidth: 240,
    minHeight: 240,
    aspectLabel: "1:1 square",
    targetRatio: 1,
    minRatio: 0.75,
    maxRatio: 1.35,
    formats: "PNG, JPEG, WebP",
    maxFileSize: "25 MB input (auto-resized to 1000 px, max 4 MB uploaded)",
    cropNote:
      "Shown in a 104 × 104 px circle on desktop and 76 × 76 px on phones (54 × 54 px on item pages). Keep your face or mark centred.",
  },
  pinnedItem: {
    id: "pinnedItem",
    label: "Pinned item photo",
    recommendedWidth: 1200,
    recommendedHeight: 1200,
    minWidth: 600,
    minHeight: 600,
    aspectLabel: "1:1 square",
    targetRatio: 1,
    minRatio: 0.7,
    maxRatio: 1.6,
    formats: "PNG, JPEG, WebP",
    maxFileSize: "25 MB input (auto-resized to 1920 px, max 4 MB uploaded)",
    cropNote:
      "Shown at roughly 409 × 380 px on desktop and 358 × 320 px on phones, cropped from the centre.",
  },
  itemPhoto: {
    id: "itemPhoto",
    label: "Item photo",
    recommendedWidth: 1200,
    recommendedHeight: 1200,
    minWidth: 600,
    minHeight: 600,
    aspectLabel: "1:1 square",
    targetRatio: 1,
    minRatio: 0.65,
    maxRatio: 1.6,
    formats: "PNG, JPEG, WebP",
    maxFileSize: "25 MB input (auto-resized to 1600 px WebP, max 4 MB uploaded)",
    cropNote:
      "Shown as a square in your stall grid and item gallery (4:5 portrait in Editorial Lookbook). Keep the item centred.",
  },
  itemAltPhoto: {
    id: "itemAltPhoto",
    label: "Second item photo",
    recommendedWidth: 1200,
    recommendedHeight: 1500,
    minWidth: 600,
    minHeight: 750,
    aspectLabel: "4:5 portrait",
    targetRatio: 4 / 5,
    minRatio: 0.6,
    maxRatio: 1.25,
    formats: "PNG, JPEG, WebP",
    maxFileSize: "25 MB input (auto-resized to 1920 px, max 4 MB uploaded)",
    cropNote:
      "Shown on hover or as a second photo in portrait 4:5 item cards (Editorial Lookbook).",
  },
  embedCover: {
    id: "embedCover",
    label: "Embed cover art",
    recommendedWidth: 400,
    recommendedHeight: 400,
    minWidth: 136,
    minHeight: 136,
    aspectLabel: "1:1 square",
    targetRatio: 1,
    minRatio: 0.8,
    maxRatio: 1.25,
    formats: "PNG, JPEG, WebP",
    maxFileSize: "25 MB input (auto-resized to 1920 px, max 4 MB uploaded)",
    cropNote:
      "Shown as a small square thumbnail (68 × 68 px desktop, 53 × 53 px phone).",
  },
};

/**
 * Matches a Stall theme editor field key + section ID to its exact upload spec.
 * Supports Editorial Lookbook (4:5 portrait items) and Mochi Cat (contained banner/avatar).
 */
export function resolveStallImageSpec(
  fieldKey: string,
  sectionId?: string,
  themeCode?: string
): StallImageSpec | null {
  const key = (fieldKey || "").toLowerCase();
  const sec = (sectionId || "").toLowerCase();

  if (key === "bannerimage") {
    const base = STALL_IMAGE_SPECS.banner;
    if (themeCode === "mochi-cat") {
      return {
        ...base,
        recommendedWidth: 1000,
        recommendedHeight: 1000,
        minWidth: 420,
        minHeight: 420,
        aspectLabel: "1:1 or transparent PNG",
        targetRatio: 1,
        minRatio: 0.6,
        maxRatio: 2.2,
        cropNote:
          "Mochi Cat floats your banner artwork inside the pastel window (object-fit: contain). A transparent PNG or square image works best.",
      };
    }
    if (themeCode === "editorial-lookbook") {
      return {
        ...base,
        recommendedWidth: 1600,
        recommendedHeight: 700,
        minWidth: 1136,
        minHeight: 490,
        aspectLabel: "2.3:1 wide",
        targetRatio: 1136 / 490,
        minRatio: 1.6,
        maxRatio: 3.4,
        cropNote:
          "Editorial Lookbook shows 1136 × 490 px on desktop and crops around your Photo position on 390 px phones.",
        cropDiagram: {
          ...base.cropDiagram!,
          desktopHeight: 490,
        },
      };
    }
    if (themeCode === "foil-pop") {
      return {
        ...base,
        label: "Foil Pop hero photo",
        recommendedWidth: 1200,
        recommendedHeight: 1200,
        minWidth: 580,
        minHeight: 580,
        aspectLabel: "1:1 square",
        targetRatio: 1,
        minRatio: 0.85,
        maxRatio: 1.2,
        cropNote:
          "Foil Pop shows a square photo: 580 px beside the headline on desktop and full width above it on phones. Keep products inside the central 85%.",
        cropDiagram: {
          label: "Hero photo crop",
          desktopWidth: 580,
          desktopHeight: 580,
          mobileWidth: 358,
          mobileHeight: 358,
          supportsFocus: true,
          safeZone: { leftPct: 8, topPct: 8, widthPct: 84, heightPct: 84, label: "Product safe zone" },
        },
      };
    }
    if (themeCode === "rose-reverie") {
      return {
        ...base,
        label: "Rose Reverie hero banner",
        recommendedWidth: 1600,
        recommendedHeight: 520,
        minWidth: 1136,
        minHeight: 370,
        aspectLabel: "3.1:1 wide",
        targetRatio: 1600 / 520,
        minRatio: 2.0,
        maxRatio: 4.5,
        cropNote:
          "Rose Reverie splits the hero on desktop (blush copy left, photo right) and stacks the photo full-width on 390 px phones. Keep the model centred in the right half, clear of the bottom-right polaroids.",
        cropDiagram: {
          label: "Hero banner crop",
          desktopWidth: 1440,
          desktopHeight: 520,
          mobileWidth: 390,
          mobileHeight: 320,
          supportsFocus: true,
          safeZone: {
            leftPct: 50,
            topPct: 8,
            widthPct: 40,
            heightPct: 78,
            label: "Model safe zone",
          },
        },
      };
    }
    if (themeCode === "noir-editorial") {
      return {
        ...base,
        label: "Noir Editorial hero banner",
        recommendedWidth: 1600,
        recommendedHeight: 520,
        minWidth: 1136,
        minHeight: 370,
        aspectLabel: "3.08:1 wide",
        targetRatio: 1600 / 520,
        minRatio: 2.0,
        maxRatio: 4.5,
        cropNote:
          "Noir Editorial shows the full 1600 × 520 px banner on desktop and a middle crop (~895 × 520 px) on 390 px phones. Keep key subjects inside x 440–1160, y 72–448.",
        cropDiagram: {
          label: "Hero banner crop",
          desktopWidth: 1600,
          desktopHeight: 520,
          mobileWidth: 895,
          mobileHeight: 520,
          supportsFocus: true,
          safeZone: {
            leftPct: 27.5,
            topPct: 14,
            widthPct: 45,
            heightPct: 72,
            label: "Safe zone (x 440–1160)",
          },
        },
      };
    }
    return base;
  }

  if (themeCode === "noir-editorial" && sec.startsWith("promo_banner") && key === "image") {
    const base = STALL_IMAGE_SPECS.banner;
    return {
      ...base,
      label: "Second campaign banner",
      recommendedWidth: 1902,
      recommendedHeight: 827,
      minWidth: 1200,
      minHeight: 520,
      aspectLabel: "2.3:1 wide",
      targetRatio: 1902 / 827,
      minRatio: 1.8,
      maxRatio: 3.4,
      cropNote:
        "Full-bleed 1902 × 827 px banner (\"THE NIGHT IS YOURS.\"). Frame subjects left and right, keeping the central area clear for the headline.",
      cropDiagram: {
        label: "Second banner crop",
        desktopWidth: 1600,
        desktopHeight: 520,
        mobileWidth: 895,
        mobileHeight: 520,
        supportsFocus: true,
        safeZone: {
          leftPct: 27.5,
          topPct: 14,
          widthPct: 45,
          heightPct: 72,
          label: "Safe zone (x 440–1160)",
        },
      },
    };
  }

  // Foil Pop square slots: every photo is shown whole.
  if (themeCode === "foil-pop" && sec.startsWith("page_background") && key === "image") {
    return {
      ...STALL_IMAGE_SPECS.banner,
      label: "Home page background",
      recommendedWidth: 1920,
      recommendedHeight: 1200,
      minWidth: 1280,
      minHeight: 800,
      aspectLabel: "16:10",
      targetRatio: 1.6,
      minRatio: 1.4,
      maxRatio: 1.85,
      cropNote: "Phones show the central strip about 547 px wide. Keep that strip quiet and put ornament at the sides.",
      cropDiagram: { label: "Background crop", desktopWidth: 1440, desktopHeight: 900, mobileWidth: 390, mobileHeight: 854, safeZone: { leftPct: 36, topPct: 0, widthPct: 28, heightPct: 100, label: "Phone strip" } },
    };
  }
  if (themeCode === "foil-pop" && sec.startsWith("promo_banner") && key === "image") {
    return {
      ...STALL_IMAGE_SPECS.banner,
      label: "Promo banner",
      recommendedWidth: 1600,
      recommendedHeight: 520,
      minWidth: 1136,
      minHeight: 370,
      aspectLabel: "40:13 wide",
      targetRatio: 1600 / 520,
      minRatio: 2.0,
      maxRatio: 4.5,
      cropNote: "Desktop crops to 1136 × 362 and phones to 358 × 208. Keep the subject inside x 440 to 1160 and y 72 to 448.",
      cropDiagram: { label: "Banner crop", desktopWidth: 1136, desktopHeight: 362, mobileWidth: 358, mobileHeight: 208, supportsFocus: false, safeZone: { leftPct: 27.5, topPct: 14, widthPct: 45, heightPct: 72, label: "Safe zone" } },
    };
  }
  if (themeCode === "foil-pop") {
    const foil = (label: string, size: number, frame: string, cropNote: string, inset = 10) => ({
      ...STALL_IMAGE_SPECS.banner,
      label,
      recommendedWidth: size,
      recommendedHeight: size,
      minWidth: Math.round(size / 2),
      minHeight: Math.round(size / 2),
      aspectLabel: "1:1 square",
      targetRatio: 1,
      minRatio: 0.85,
      maxRatio: 1.2,
      cropNote,
      cropDiagram: {
        label: frame,
        desktopWidth: 228,
        desktopHeight: 228,
        mobileWidth: 174,
        mobileHeight: 174,
        safeZone: { leftPct: inset, topPct: inset, widthPct: 100 - inset * 2, heightPct: 100 - inset * 2, label: "Safe zone" },
      },
    });
    if ((sec.startsWith("pinned_item") && key === "secondaryimage") || (sec.startsWith("section_photos") && (key === "firstphoto" || key === "secondphoto"))) {
      return foil("Foil detail photo", 1200, "Detail crop", "Shown at 228 px square beside the pinned item on desktop. Keep the detail inside the central area.");
    }
    if (sec.startsWith("item_page") && key === "secondphoto") {
      return foil("Demo second item photo", 1200, "Item photo", "Demo only: your own items use their own photos.");
    }
    if (key === "logoimage") {
      return foil("Logo mark", 400, "Logo mark", "Shown at 38 px in the header. Keep the mark inside the central 196 px circle.", 25);
    }
  }

  if (themeCode === "rose-reverie" && sec.startsWith("promo_banner") && key === "image") {
    const base = STALL_IMAGE_SPECS.banner;
    return {
      ...base,
      label: "Promo banner",
      recommendedWidth: 1600,
      recommendedHeight: 520,
      minWidth: 1136,
      minHeight: 370,
      aspectLabel: "3.1:1 wide",
      targetRatio: 1600 / 520,
      minRatio: 2.0,
      maxRatio: 4.5,
      cropNote:
        "Shown full-width at 1600 × 520 px with the cream headline panel on the left on desktop and stacked above the panel on 390 px phones. Keep faces on the right half.",
      cropDiagram: {
        label: "Promo banner crop",
        desktopWidth: 1280,
        desktopHeight: 416,
        mobileWidth: 358,
        mobileHeight: 220,
        safeZone: {
          leftPct: 48,
          topPct: 8,
          widthPct: 46,
          heightPct: 84,
          label: "Subject safe zone",
        },
      },
    };
  }

  if (
    themeCode === "rose-reverie" &&
    (key === "polaroidoneimage" || key === "polaroidtwoimage")
  ) {
    return {
      ...STALL_IMAGE_SPECS.itemPhoto,
      label: key === "polaroidoneimage" ? "Hero polaroid 1" : "Hero polaroid 2",
      recommendedWidth: 800,
      recommendedHeight: 900,
      minWidth: 400,
      minHeight: 450,
      aspectLabel: "8:9 portrait",
      targetRatio: 8 / 9,
      minRatio: 0.65,
      maxRatio: 1.35,
      cropNote:
        "Shown inside the tilted polaroid frame on the bottom corners of the hero. Keep the focal point centred.",
    };
  }

  if (key === "bgphotourl") return STALL_IMAGE_SPECS.pageBackground;
  if (key === "bgimage") return STALL_IMAGE_SPECS.sectionBackground;

  if (key === "avatarimage") {
    const base = STALL_IMAGE_SPECS.avatar;
    if (themeCode === "mochi-cat") {
      return {
        ...base,
        cropNote:
          "Mochi Cat shows your profile photo at 90 × 90 px on desktop and 72 × 72 px on phones using contain fit. Transparent PNG or 1:1 works best.",
      };
    }
    if (themeCode === "rose-reverie") {
      return {
        ...base,
        recommendedWidth: 400,
        recommendedHeight: 400,
        minWidth: 240,
        minHeight: 240,
        cropNote:
          "Rose Reverie shows your seller avatar in a 56 × 56 px circle on the stall strip (44 × 44 px on item pages). Keep your face or monogram centred.",
      };
    }
    if (themeCode === "noir-editorial") {
      return {
        ...base,
        label: "Stall logo mark",
        recommendedWidth: 400,
        recommendedHeight: 400,
        minWidth: 196,
        minHeight: 196,
        cropNote:
          "Noir Editorial shows your 400 × 400 px round-safe mark in the header and seller strip. Keep the logo inside the central 196 px.",
      };
    }
    return base;
  }

  if (key === "previewcover") return STALL_IMAGE_SPECS.embedCover;
  if (key === "altimage") return STALL_IMAGE_SPECS.itemAltPhoto;

  if (themeCode === "rose-reverie" && sec.startsWith("pinned_item") && key === "secondaryimage") {
    return {
      ...STALL_IMAGE_SPECS.pinnedItem,
      label: "Pinned editorial photo",
      recommendedWidth: 1200,
      recommendedHeight: 1200,
      minWidth: 600,
      minHeight: 600,
      aspectLabel: "1:1 square (4:5 safe zone)",
      cropNote:
        "Shown beside the pinned item on desktop (3:4 portrait crop). Keep the subject inside the central 4:5 safe zone.",
      cropDiagram: {
        label: "Editorial crop",
        desktopWidth: 1200,
        desktopHeight: 1200,
        mobileWidth: 358,
        mobileHeight: 448,
        safeZone: {
          leftPct: 10,
          topPct: 0,
          widthPct: 80,
          heightPct: 100,
          label: "Central 4:5 safe zone",
        },
      },
    };
  }

  if (sec.startsWith("pinned_item") && key === "image") {
    if (themeCode === "rose-reverie") {
      return {
        ...STALL_IMAGE_SPECS.pinnedItem,
        recommendedWidth: 1200,
        recommendedHeight: 1200,
        minWidth: 600,
        minHeight: 600,
        aspectLabel: "1:1 square (4:5 safe zone)",
        cropNote:
          "Rose Reverie shows the pinned item in a tall portrait frame (4:5 on 390 px phones). Keep the garment inside the central 4:5 safe zone.",
        cropDiagram: {
          label: "Pinned item crop",
          desktopWidth: 1200,
          desktopHeight: 1200,
          mobileWidth: 358,
          mobileHeight: 448,
          safeZone: {
            leftPct: 10,
            topPct: 0,
            widthPct: 80,
            heightPct: 100,
            label: "Central 4:5 safe zone",
          },
        },
      };
    }
    if (themeCode === "noir-editorial") {
      return {
        ...STALL_IMAGE_SPECS.pinnedItem,
        recommendedWidth: 1200,
        recommendedHeight: 1200,
        minWidth: 600,
        minHeight: 600,
        aspectLabel: "1:1 square (4:5 safe zone)",
        cropNote:
          "Noir Editorial shows the pinned item in a 4:5 portrait frame. Keep the garment inside the central 4:5 safe zone.",
        cropDiagram: {
          label: "Pinned item crop",
          desktopWidth: 1200,
          desktopHeight: 1200,
          mobileWidth: 358,
          mobileHeight: 448,
          safeZone: {
            leftPct: 10,
            topPct: 0,
            widthPct: 80,
            heightPct: 100,
            label: "Central 4:5 safe zone",
          },
        },
      };
    }
    if (themeCode === "editorial-lookbook") {
      return {
        ...STALL_IMAGE_SPECS.pinnedItem,
        recommendedWidth: 1400,
        recommendedHeight: 760,
        minWidth: 700,
        minHeight: 380,
        aspectLabel: "1.85:1 landscape",
        targetRatio: 1.85,
        minRatio: 1.25,
        maxRatio: 2.5,
        cropNote: "Editorial Lookbook shows the pinned item photo at roughly 1.85:1 landscape on desktop.",
      };
    }
    return STALL_IMAGE_SPECS.pinnedItem;
  }

  if (sec.startsWith("catalog") && key === "image") {
    if (themeCode === "rose-reverie") {
      return {
        ...STALL_IMAGE_SPECS.itemPhoto,
        recommendedWidth: 1200,
        recommendedHeight: 1200,
        minWidth: 600,
        minHeight: 600,
        aspectLabel: "1:1 square (4:5 safe zone)",
        cropNote:
          "Rose Reverie shows item photos near-square in the stall grid and 4:5 portrait on the item page gallery. Keep items inside the central 4:5 safe zone.",
        cropDiagram: {
          label: "Item photo crop",
          desktopWidth: 1200,
          desktopHeight: 1200,
          mobileWidth: 358,
          mobileHeight: 448,
          safeZone: {
            leftPct: 10,
            topPct: 0,
            widthPct: 80,
            heightPct: 100,
            label: "Central 4:5 safe zone",
          },
        },
      };
    }
    if (themeCode === "noir-editorial") {
      return {
        ...STALL_IMAGE_SPECS.itemPhoto,
        recommendedWidth: 1200,
        recommendedHeight: 1200,
        minWidth: 600,
        minHeight: 600,
        aspectLabel: "1:1 square (4:5 safe zone)",
        cropNote:
          "Noir Editorial shows item photos in tall portrait grid cards and a 1:1 square item gallery. Keep the full product inside the central frame.",
        cropDiagram: {
          label: "Item photo crop",
          desktopWidth: 1200,
          desktopHeight: 1200,
          mobileWidth: 358,
          mobileHeight: 448,
          safeZone: {
            leftPct: 10,
            topPct: 0,
            widthPct: 80,
            heightPct: 100,
            label: "Central 4:5 safe zone",
          },
        },
      };
    }
    if (themeCode === "editorial-lookbook") {
      return {
        ...STALL_IMAGE_SPECS.itemPhoto,
        recommendedWidth: 1200,
        recommendedHeight: 1500,
        minWidth: 600,
        minHeight: 750,
        aspectLabel: "4:5 portrait",
        targetRatio: 4 / 5,
        minRatio: 0.6,
        maxRatio: 1.25,
        cropNote: "Editorial Lookbook shows items in 4:5 portrait cards. Keep the item centred.",
      };
    }
    return STALL_IMAGE_SPECS.itemPhoto;
  }

  if (sectionId === "irl_looks" || /^look\d+image$/i.test(key)) {
    return {
      ...STALL_IMAGE_SPECS.itemPhoto,
      recommendedWidth: 960,
      recommendedHeight: 1200,
      minWidth: 480,
      minHeight: 600,
      aspectLabel: "4:5 portrait",
      targetRatio: 4 / 5,
      minRatio: 0.55,
      maxRatio: 1.0,
      cropNote: "Shown as a portrait card in Spotted: IRL Looks. Keep the subject centred.",
    };
  }
  if (key.includes("logo") || key.includes("avatar")) return STALL_IMAGE_SPECS.avatar;
  if (key.includes("banner") || key.includes("hero")) return STALL_IMAGE_SPECS.banner;
  return STALL_IMAGE_SPECS.itemPhoto;
}

export interface StallImageWarning {
  code: "too_small" | "wrong_shape";
  message: string;
}

/**
 * Computes human-readable warnings when an uploaded (or linked) image is too small
 * or has an aspect ratio that will crop awkwardly in its stall slot.
 * Non-blocking: sellers can still keep the image if they want.
 */
export function checkStallImageDimensions(
  width: number,
  height: number,
  spec: StallImageSpec
): StallImageWarning[] {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return [];
  }
  const warnings: StallImageWarning[] = [];
  const w = Math.round(width);
  const h = Math.round(height);

  if (w < spec.minWidth || h < spec.minHeight) {
    warnings.push({
      code: "too_small",
      message: `This image is ${w} × ${h} px, which may look soft on your stall. Aim for at least ${spec.minWidth} × ${spec.minHeight} px (${spec.recommendedWidth} × ${spec.recommendedHeight} px is ideal).`,
    });
  }

  const ratio = w / h;
  if (ratio < spec.minRatio || ratio > spec.maxRatio) {
    const actualRatio = ratio >= 1 ? `${ratio.toFixed(1)}:1` : `1:${(1 / ratio).toFixed(1)}`;
    warnings.push({
      code: "wrong_shape",
      message: `This image is shaped ${actualRatio}, which will be cropped to fit ${spec.aspectLabel}. Check the crop outline above or upload a closer shape.`,
    });
  }

  return warnings;
}

/**
 * Calculates the visible phone crop window rectangle inside the desktop frame
 * as percentages (0–100) for the to-scale SVG crop diagram.
 */
export function computePhoneCropRect(
  frame: StallCropFrame,
  focus: StallBannerFocus = "center"
): { xPct: number; yPct: number; wPct: number; hPct: number } {
  const deskRatio = frame.desktopWidth / frame.desktopHeight;
  const mobRatio = frame.mobileWidth / frame.mobileHeight;

  if (mobRatio < deskRatio) {
    // Phone is taller/narrower than desktop -> trims left & right sides
    const wPct = Math.min(100, Math.max(12, (mobRatio / deskRatio) * 100));
    const leftPct =
      frame.supportsFocus && focus === "left"
        ? 0
        : frame.supportsFocus && focus === "right"
          ? 100 - wPct
          : (100 - wPct) / 2;
    return { xPct: leftPct, yPct: 0, wPct, hPct: 100 };
  }

  // Phone is wider than desktop -> trims top & bottom
  const hPct = Math.min(100, Math.max(12, (deskRatio / mobRatio) * 100));
  return { xPct: 0, yPct: (100 - hPct) / 2, wPct: 100, hPct };
}
