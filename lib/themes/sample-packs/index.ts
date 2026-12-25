import type { ThemeShowcase } from "@/lib/themes/showcase";
import painter from "./painter.json" with { type: "json" };
import plumber from "./plumber.json" with { type: "json" };
import gymWear from "./gym-wear.json" with { type: "json" };
import homeDiy from "./home-diy.json" with { type: "json" };

export type SamplePackThemeKey = "painter" | "plumber" | "gym-wear" | "home-diy";

export interface SampleFonts {
  heading: string | null;
  body: string | null;
  mono: string | null;
}

export interface SampleMenuItem {
  label: string;
  href: string;
  children?: { label: string; href: string }[];
}

export interface SampleBlogPost {
  isDemo: true;
  title: string;
  slug: string;
  summary: string;
  category: string;
  daysAgo: number;
  paragraphs: string[];
  list: string[];
}

export interface SampleReview {
  isDemo: true;
  claim?: true;
  quote: string;
  author: string;
  location?: string;
  rating?: number;
  note?: string;
}

export interface SampleFaqItem {
  isDemo: true;
  question: string;
  answer: string;
}

export interface TrustClaimItem {
  isDemo: true;
  claim: true;
  text: string;
}

export interface SampleAboutSection {
  eyebrow: string;
  heading: string;
  paragraphs: string[];
  highlights: { label: string; value: string }[];
}

export interface SampleBlogPageCopy {
  heading: string;
  subheading: string;
  readMoreLabel: string;
  backToBlogLabel: string;
}

export interface WebsiteSamplePack {
  isDemo: true;
  demoNotice: string;
  theme: "painter" | "plumber";
  kind: "website";
  brandName: string;
  tagline: string;
  currency: "GBP";
  currencySymbol: "£";
  fonts: SampleFonts;
  menu: SampleMenuItem[];
  hero: {
    eyebrow: string;
    heading: string;
    subheading: string;
    emergencyLine?: string;
    callLabel: string;
    callHref: string;
    quoteLabel: string;
    quoteHref: string;
  };
  trustStrip?: {
    badgePlaceholder: TrustClaimItem;
    responseTime: TrustClaimItem;
    reviewCount: TrustClaimItem;
  };
  servicesPage: {
    heading: string;
    subheading: string;
    detailCtaLabel: string;
  };
  services: {
    isDemo: true;
    id: string;
    slug: string;
    title: string;
    priceFrom: number;
    priceLabel: string;
    summary: string;
    detail: {
      overview: string;
      typicalDuration: string;
      whatsIncluded: string[];
      guarantee: string;
    };
  }[];
  projectsPage: {
    heading: string;
    subheading: string;
  };
  beforeAfter: {
    isDemo: true;
    slug: string;
    title: string;
    location: string;
    duration: string;
    beforeNote: string;
    afterNote: string;
  }[];
  process: { step: string; title: string; text: string }[];
  serviceAreas: string[];
  reviews: SampleReview[];
  faq: SampleFaqItem[];
  about: SampleAboutSection;
  blogPage: SampleBlogPageCopy;
  blogPosts: SampleBlogPost[];
  contact: {
    heading: string;
    subheading: string;
    phone: string;
    emergencyPhone?: string;
    email: string;
    address: string;
    hours: string;
    formHeading: string;
    formSubheading: string;
    formButton: string;
  };
  footer: { summary: string; copyright: string };
}

export interface ShopSamplePack {
  isDemo: true;
  demoNotice: string;
  theme: "gym-wear" | "home-diy";
  kind: "store";
  brandName: string;
  tagline: string;
  currency: "GBP";
  currencySymbol: "£";
  fonts: SampleFonts;
  menu: SampleMenuItem[];
  hero: {
    eyebrow: string;
    heading: string;
    subheading: string;
    ctaLabel: string;
    ctaHref: string;
  };
  collectionPage: {
    heading: string;
    subheading: string;
    filters: { key: string; label: string; options: string[] }[];
    sortOptions: string[];
  };
  collections: { name: string; slug: string; description: string }[];
  products: {
    isDemo: true;
    name: string;
    slug: string;
    badge?: "New" | "Sale" | string;
    price: number;
    compareAtPrice?: number;
    category: string;
    description: string;
    variants: string[];
    sizes?: string[];
    fitNotes?: string;
    specs?: { size: string; finish: string; coverage: string };
  }[];
  sizeGuide?: { size: string; chestCm: string; waistCm: string; hipCm: string }[];
  shopTheProject?: {
    heading: string;
    subheading: string;
    sceneTitle: string;
    sceneNote: string;
    hotspots: {
      id: string;
      xPercent: number;
      yPercent: number;
      productSlug: string;
      label: string;
      note: string;
    }[];
  };
  reviews: SampleReview[];
  faq: SampleFaqItem[];
  cart: {
    heading: string;
    emptyTitle: string;
    emptyBody: string;
    emptyCtaLabel: string;
    checkoutLabel: string;
    subtotalLabel: string;
    shippingNote: string;
  };
  search: {
    heading: string;
    placeholder: string;
    emptyTitle: string;
    emptyBody: string;
    popularTerms: string[];
  };
  about: SampleAboutSection;
  blogPage: SampleBlogPageCopy;
  blogPosts: SampleBlogPost[];
  newsletter: { heading: string; subheading: string; buttonLabel: string };
  contact: {
    heading: string;
    subheading: string;
    phone: string;
    email: string;
    address: string;
    hours: string;
    formHeading: string;
    formButton: string;
  };
  footer: { summary: string; copyright: string };
}

export type SamplePack = WebsiteSamplePack | ShopSamplePack;

export const SAMPLE_PACKS: Record<SamplePackThemeKey, SamplePack> = {
  painter: painter as WebsiteSamplePack,
  plumber: plumber as WebsiteSamplePack,
  "gym-wear": gymWear as ShopSamplePack,
  "home-diy": homeDiy as ShopSamplePack,
};

export function getSamplePack(theme: SamplePackThemeKey): SamplePack {
  return SAMPLE_PACKS[theme];
}

/** Converts a shop sample pack into the ThemeShowcase shape used by `/theme-preview`. */
export function toThemeShowcase(pack: ShopSamplePack, imageBase: string): ThemeShowcase {
  return {
    storeName: pack.brandName,
    categories: pack.collections.map((c, idx) => ({
      name: c.name,
      image: `${imageBase}/collection-${idx + 1}.webp`,
    })),
    products: pack.products.map((p, idx) => ({
      name: p.name,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      image: `${imageBase}/product-${idx + 1}.webp`,
      description: p.description,
    })),
    sections: {
      header: {
        brandName: pack.brandName,
        menu: pack.menu,
      },
      hero: {
        eyebrow: pack.hero.eyebrow,
        heading: pack.hero.heading,
        subheading: pack.hero.subheading,
        ctaLabel: pack.hero.ctaLabel,
        ctaHref: pack.hero.ctaHref,
      },
      collection_grid: {
        heading: pack.collectionPage.heading,
        subheading: pack.collectionPage.subheading,
        filters: pack.collectionPage.filters,
        sortOptions: pack.collectionPage.sortOptions,
      },
      cart_drawer: { ...pack.cart },
      search: { ...pack.search },
      newsletter: { ...pack.newsletter },
      footer: { ...pack.footer },
    },
  };
}

export interface LocalServiceMenuLink {
  title: string;
  href: string;
  children?: { title: string; href: string }[];
}

export interface WebsiteSectionDefaults {
  header: Record<string, unknown>;
  headerMenu: LocalServiceMenuLink[];
  hero: Record<string, unknown>;
  callBanner: Record<string, unknown>;
  servicesGrid: Record<string, unknown>;
  beforeAfter: Record<string, unknown>;
  process: Record<string, unknown>;
  reviews: Record<string, unknown>;
  serviceAreas: Record<string, unknown>;
  faq: Record<string, unknown>;
  quoteForm: Record<string, unknown>;
  latestPosts: Record<string, unknown>;
}

/**
 * Maps a website sample pack (`painter` or `plumber`) to Pixel's `localServiceSections`
 * defaults and `followMenuLinks`-compatible header menu (including the Services dropdown).
 */
export function toWebsiteSectionDefaults(pack: WebsiteSamplePack): WebsiteSectionDefaults {
  const navLabel = (href: string, fallback: string) =>
    pack.menu.find((m) => m.href === href)?.label ?? fallback;

  const headerMenu: LocalServiceMenuLink[] = pack.menu.map((item) => ({
    title: item.label,
    href: item.href === "/projects" ? "/work" : item.href,
    ...(item.children?.length
      ? {
          children: item.children.map((c) => ({
            title: c.label,
            href: c.href,
          })),
        }
      : {}),
  }));

  const trustBadges = pack.trustStrip
    ? [
        {
          label: pack.trustStrip.badgePlaceholder.text,
          isDemo: pack.trustStrip.badgePlaceholder.isDemo,
          claim: pack.trustStrip.badgePlaceholder.claim,
        },
        {
          label: pack.trustStrip.responseTime.text,
          isDemo: pack.trustStrip.responseTime.isDemo,
          claim: pack.trustStrip.responseTime.claim,
        },
        {
          label: pack.trustStrip.reviewCount.text,
          isDemo: pack.trustStrip.reviewCount.isDemo,
          claim: pack.trustStrip.reviewCount.claim,
        },
      ]
    : [];

  return {
    header: {
      brandName: pack.brandName,
      tagline: pack.tagline,
      emergencyLabel: pack.hero.emergencyLine ? "24/7 Emergency" : "",
      emergencyPhone: pack.contact.emergencyPhone ?? "",
      ctaLabel: pack.hero.quoteLabel,
      ctaUrl: pack.hero.quoteHref,
      navHome: navLabel("/", "Home"),
      navAbout: navLabel("/about", "About"),
      navServices: navLabel("/services", "Services"),
      navWork: navLabel("/projects", "Projects"),
      navContact: navLabel("/contact", "Contact"),
      navBlog: navLabel("/blog", "Blog"),
      navBook: navLabel("/book", "Book"),
    },
    headerMenu,
    hero: {
      eyebrow: pack.hero.eyebrow,
      heading: pack.hero.heading,
      intro: pack.hero.subheading,
      callLabel: pack.hero.callLabel,
      callPhone: pack.contact.phone,
      quoteLabel: pack.hero.quoteLabel,
      quoteUrl: pack.hero.quoteHref,
      trustBadges,
    },
    callBanner: {
      eyebrow: pack.contact.emergencyPhone ? "24/7 Emergency" : "Direct line",
      heading: pack.hero.emergencyLine ?? pack.hero.callLabel,
      description: pack.contact.subheading,
      availability: pack.contact.hours,
      phoneLabel: pack.hero.callLabel,
      phoneNumber: pack.contact.emergencyPhone ?? pack.contact.phone,
      buttonLabel: pack.hero.quoteLabel,
      buttonUrl: pack.hero.quoteHref,
    },
    servicesGrid: {
      eyebrow: "Services",
      heading: pack.servicesPage.heading,
      intro: pack.servicesPage.subheading,
      items: pack.services.map((s) => ({
        isDemo: s.isDemo,
        title: s.title,
        description: s.summary,
        priceNote: s.priceLabel,
        linkLabel: pack.servicesPage.detailCtaLabel,
        linkUrl: `/services#${s.id}`,
      })),
      ctaLabel: pack.servicesPage.detailCtaLabel,
      ctaUrl: "/services",
    },
    beforeAfter: {
      eyebrow: "Projects",
      heading: pack.projectsPage.heading,
      intro: pack.projectsPage.subheading,
      beforeLabel: "Before",
      afterLabel: "After",
      items: pack.beforeAfter.map((p) => ({
        isDemo: p.isDemo,
        title: p.title,
        category: p.location,
        summary: `${p.beforeNote} -> ${p.afterNote}`,
      })),
    },
    process: {
      eyebrow: "How it works",
      heading: "Our process",
      items: pack.process.map((step) => ({
        stepNumber: step.step,
        title: step.title,
        description: step.text,
      })),
    },
    reviews: {
      eyebrow: "Reviews",
      heading: "What local clients say",
      items: pack.reviews.map((r) => ({
        isDemo: r.isDemo,
        claim: r.claim ?? true,
        quote: r.quote,
        author: r.author,
        location: r.location ?? "",
        rating: r.rating ?? 5,
      })),
    },
    serviceAreas: {
      eyebrow: "Coverage",
      heading: "Areas we cover",
      areas: pack.serviceAreas.map((name) => ({ name, detail: "" })),
      ctaLabel: pack.hero.quoteLabel,
      ctaUrl: pack.hero.quoteHref,
    },
    faq: {
      eyebrow: "FAQ",
      heading: "Common questions",
      items: pack.faq.map((f) => ({
        isDemo: f.isDemo,
        question: f.question,
        answer: f.answer,
      })),
    },
    quoteForm: {
      eyebrow: "Contact",
      heading: pack.contact.heading,
      intro: pack.contact.subheading,
      phone: pack.contact.phone,
      email: pack.contact.email,
      hours: pack.contact.hours,
      location: pack.contact.address,
      formTitle: pack.contact.formHeading,
      serviceOptions: pack.services.map((s) => ({ label: s.title })),
      buttonLabel: pack.contact.formButton,
    },
    latestPosts: {
      eyebrow: "Blog",
      title: pack.blogPage.heading,
      intro: pack.blogPage.subheading,
      order: "newest",
      limit: 3,
      chosen: [],
      buttonLabel: "View all posts",
    },
  };
}
